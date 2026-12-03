import json
import os
from copy import deepcopy
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import ai_assistant
import main
from main import ReportRequest, build_ai_context, episodes, wells


CONTEXT = {
    "well": "WELL-00024",
    "source": "3W Petrobras · sample.parquet",
    "model": "Regressão Linear + XGBoost",
    "target": "P-TPT",
    "features": ["P-ANULAR", "P-MON-CKP", "P-JUS-CKGL"],
    "metrics": {
        "treino": 1000,
        "calibracao": 100,
        "teste": 500,
        "avaliados": 480,
        "mae_bar": 1.2345,
        "mape_pct": 2.5,
        "r2": 0.81,
        "cobertura_pct": 74.2,
        "faixa_pct": 3.2,
        "estimativas_pct": 95.0,
        "treino_ate": "2024-01-01",
        "teste_inicio": "2024-02-01",
    },
    "episode": {
        "id": "WELL-00024_1",
        "samples": 90,
        "start": "2024-02-01T00:00:00",
        "end": "2024-02-01T00:30:00",
        "mape_pct": 2.1,
        "variation_pct": 3.0,
        "missing_input_pct": 0.0,
    },
    "simulation": None,
    "current_sample": {
        "timestamp": "2024-02-01T00:10:00",
        "status": "ok",
        "origin": "fisico",
        "physical_reading_bar": 255.1,
        "displayed_pressure_bar": 255.0,
        "estimated_bar": 254.8,
        "interval_lower_bar": 246.6464,
        "interval_upper_bar": 262.9536,
        "index": 20,
        "interval_pct": 3.2,
        "outside_training_range": False,
        "high_uncertainty": False,
        "input_signals_bar": {
            "P-ANULAR": 250.0,
            "P-MON-CKP": 32.5,
            "P-JUS-CKGL": 120.0,
        },
        "missing_inputs": [],
    },
    "scope": "Replay histórico; falhas exclusivamente simuladas; sem telemetria ao vivo.",
}


class DemoModeTests(unittest.TestCase):
    def setUp(self):
        self.environment = patch.dict(os.environ, {
            "DEEPRESS_AI_API_KEY": "",
            "DEEPRESS_AI_BASE_URL": "",
            "DEEPRESS_AI_MODEL": "",
        })
        self.environment.start()
        self.addCleanup(self.environment.stop)

    def test_status_explicitly_reports_demo_mode(self):
        self.assertEqual(ai_assistant.status(), {
            "configured": False,
            "mode": "demonstracao",
            "model": None,
        })

    def test_report_contains_selected_well_and_demo_disclosure(self):
        report = ai_assistant.generate_report(CONTEXT)
        self.assertEqual(report["mode"], "demonstracao")
        self.assertIn("WELL-00024", report["content"])
        self.assertIn("SEM LLM", report["content"])
        self.assertIn("1.2345 bar", report["content"])
        self.assertIn("Análise do histórico de falhas simuladas", report["content"])
        self.assertEqual(report["simulation_history"], [])

    def test_demo_report_separates_fault_history_count(self):
        context = deepcopy(CONTEXT)
        context["simulation_history"] = [
            {"number": 1, "mode": "desconexao", "started_at": "2024-02-01T00:05:00",
             "restored_at": "2024-02-01T00:10:00"},
            {"number": 2, "mode": "deriva", "started_at": "2024-02-01T00:15:00",
             "restored_at": None},
        ]
        report = ai_assistant.generate_report(context)
        self.assertEqual(report["simulation_history"], context["simulation_history"])
        self.assertIn("Foram registradas 2 falha(s) simulada(s)", report["content"])
        self.assertIn("Resultados observados no teste independente", report["content"])
        self.assertIn("Interpretação de confiabilidade", report["content"])

    def test_chat_answers_with_contextual_metric(self):
        answer = ai_assistant.answer_question(CONTEXT, "O que significa MAE?", [])
        self.assertEqual(answer["mode"], "demonstracao")
        self.assertIn("1.2345 bar", answer["content"])
        self.assertIn("erro absoluto médio", answer["content"].casefold())

    def test_chat_answers_with_selected_pressure_and_sensor_values(self):
        pressure = ai_assistant.answer_question(CONTEXT, "Qual é a pressão atual do P-TPT?", [])
        sensor = ai_assistant.answer_question(CONTEXT, "O que mede P-ANULAR e qual seu valor?", [])
        self.assertIn("255.0 bar", pressure["content"])
        self.assertIn("254.8 bar", pressure["content"])
        self.assertIn("espaço anular", sensor["content"])
        self.assertIn("250.0 bar", sensor["content"])

    def test_chat_uses_prior_question_to_answer_a_follow_up(self):
        history = [{"role": "user", "content": "Como interpretar o MAE?"}]
        answer = ai_assistant.answer_question(CONTEXT, "E isso é bom?", history)
        self.assertIn("Complementando", answer["content"])
        self.assertIn("menor significa menor erro médio", answer["content"].casefold())
        self.assertIn("não há um limite universal", answer["content"])

    def test_chat_varies_wording_and_handles_unknown_topics_honestly(self):
        first = ai_assistant.answer_question(CONTEXT, "O que é MAE?", [])
        second = ai_assistant.answer_question(CONTEXT, "Qual foi o MAE?", [])
        unknown = ai_assistant.answer_question(CONTEXT, "Qual a previsão do tempo?", [])
        self.assertNotEqual(first["content"], second["content"])
        self.assertIn("não encontrei esse dado", unknown["content"].casefold())
        self.assertIn("contexto local", unknown["content"].casefold())

    def test_interval_uses_exact_api_bounds_and_exposes_the_snapshot(self):
        answer = ai_assistant.answer_question(CONTEXT, "Qual é a faixa de incerteza em bar neste instante?", [])
        self.assertEqual(answer["answer_source"], "local")
        self.assertEqual(answer["topic"], "interval")
        self.assertIn("246.6464 bar a 262.9536 bar", answer["content"])
        self.assertEqual(answer["evidence"]["index"], 20)
        self.assertEqual(answer["evidence"]["timestamp"], CONTEXT["current_sample"]["timestamp"])
        self.assertTrue(answer["follow_ups"])

    def test_refusal_has_actual_causes_and_never_claims_a_value_was_used(self):
        context = deepcopy(CONTEXT)
        context["current_sample"].update(origin="indisponivel", displayed_pressure_bar=None,
                                         physical_reading_bar=None, estimated_bar=None,
                                         missing_inputs=["P-ANULAR"])
        answer = ai_assistant.answer_question(context, "Por que a estimativa foi recusada?", [])
        self.assertEqual(answer["topic"], "refusal")
        self.assertIn("P-ANULAR", answer["content"])
        self.assertIn("pressão apresentada está indisponível", answer["content"])
        self.assertNotIn("— bar", answer["content"])

    def test_selected_sensor_and_gap_are_respected_on_follow_up(self):
        context = deepcopy(CONTEXT)
        context["selected_sensor"] = "P-MON-CKP"
        answer = ai_assistant.answer_question(context, "Qual é a leitura atual?", [])
        self.assertIn("P-MON-CKP: 32.5 bar", answer["content"])
        history = [
            {"role": "user", "content": "Qual a pressão do P-ANULAR?"},
            {"role": "assistant", "content": "1 bar (valor anterior)"},
            {"role": "user", "content": "E agora?"},
        ]
        context["current_sample"]["input_signals_bar"]["P-ANULAR"] = None
        answer = ai_assistant.answer_question(context, "E esse sensor?", history)
        self.assertIn("P-ANULAR: indisponível", answer["content"])
        self.assertNotIn("1 bar", answer["content"])

    def test_unavailable_telemetry_and_simulated_physical_reading(self):
        context = deepcopy(CONTEXT)
        context["simulation"] = {"mode": "travado", "starts_at": "2024-02-01T00:09:00",
                                 "active_at_selected_point": True, "first_alert_at": "2024-02-01T00:20:00",
                                 "alert_delay_min": 11}
        answer = ai_assistant.answer_question(context, "Qual é a leitura do P-TPT?", [])
        self.assertIn("Leitura simulada", answer["content"])
        self.assertNotIn("leitura histórica", answer["content"].casefold())
        alert = ai_assistant.answer_question(context, "Quando o alerta foi detectado?", [])
        self.assertIn("Nenhum alerta foi observado", alert["content"])
        self.assertNotIn("00:20:00", alert["content"])
        unavailable = ai_assistant.answer_question(context, "Qual a temperatura dos sensores agora?", [])
        self.assertEqual(unavailable["topic"], "unsupported")
        self.assertNotIn("255.0 bar", unavailable["content"])

    def test_adjacent_trend_reports_change_and_does_not_fill_gaps(self):
        context = deepcopy(CONTEXT)
        context["current_sample"]["previous_sample"] = {"physical_reading_bar": 253.5}
        answer = ai_assistant.answer_question(context, "O P-TPT subiu em relação à amostra anterior?", [])
        self.assertIn("subiu 1.6 bar", answer["content"])
        context["current_sample"]["previous_sample"] = None
        answer = ai_assistant.answer_question(context, "O P-TPT subiu em relação à amostra anterior?", [])
        self.assertIn("indisponível", answer["content"])

    def test_reliability_analysis_explains_observed_coverage_without_score(self):
        result = ai_assistant.analyze_reliability(CONTEXT)
        self.assertEqual(result["mode"], "demonstracao")
        self.assertIn("SEM LLM", result["content"])
        self.assertIn("15.80 pontos percentuais abaixo", result["content"])
        self.assertIn("não é aprovação", result["content"])
        self.assertIn("nem substitui sensores", result["content"])

    def test_external_provider_requires_https(self):
        with patch.dict(os.environ, {
            "DEEPRESS_AI_API_KEY": "test-key",
            "DEEPRESS_AI_BASE_URL": "http://provider.invalid/v1/chat/completions",
            "DEEPRESS_AI_MODEL": "test-model",
        }):
            provider_status = ai_assistant.status()
        self.assertFalse(provider_status["configured"])
        self.assertIn("Use HTTPS", provider_status["error"])


class ProviderTests(unittest.TestCase):
    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self, _limit):
            return json.dumps({
                "choices": [{"message": {"content": "Resposta gerada pelo provedor."}}],
            }).encode()

    class FakeResponsesResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self, _limit):
            return json.dumps({
                "output": [
                    {"type": "reasoning", "summary": []},
                    {
                        "type": "message",
                        "content": [
                            {"type": "output_text", "text": "Análise de confiabilidade."},
                        ],
                    },
                ],
            }).encode()

    def test_report_uses_configured_openai_compatible_provider(self):
        context = deepcopy(CONTEXT)
        context["simulation_history"] = [
            {"number": 1, "mode": "desconexao", "started_at": "2024-02-01T00:05:00",
             "restored_at": "2024-02-01T00:10:00"},
        ]
        with patch(
            "ai_assistant._configuration",
            return_value=("test-key", "https://provider.invalid/v1/chat/completions", "test-model"),
        ), patch("ai_assistant.urlopen", return_value=self.FakeResponse()) as urlopen:
            result = ai_assistant.generate_report(context)

        self.assertEqual(result["mode"], "generativa")
        self.assertEqual(result["model"], "test-model")
        self.assertEqual(result["content"], "Resposta gerada pelo provedor.")
        self.assertEqual(result["simulation_history"], context["simulation_history"])
        request = urlopen.call_args.args[0]
        self.assertEqual(request.get_header("Authorization"), "Bearer test-key")
        payload = json.loads(request.data)
        self.assertEqual(payload["model"], "test-model")
        self.assertIn("Análise do histórico de falhas simuladas", payload["messages"][0]["content"])
        self.assertIn("WELL-00024", payload["messages"][1]["content"])
        self.assertIn("2024-02-01T00:05:00", payload["messages"][1]["content"])
        self.assertNotIn("test-key", request.data.decode())

    def test_chat_sends_context_and_recent_history(self):
        history = [{"role": "user", "content": "O que é o modelo?"}]
        with patch(
            "ai_assistant._configuration",
            return_value=("test-key", "https://provider.invalid/v1/chat/completions", "test-model"),
        ), patch("ai_assistant.urlopen", return_value=self.FakeResponse()) as urlopen:
            result = ai_assistant.answer_question(CONTEXT, "Como funciona a separação centrífuga?", history)

        self.assertEqual(result["mode"], "generativa")
        self.assertEqual(result["content"], "Resposta gerada pelo provedor.")
        payload = json.loads(urlopen.call_args.args[0].data)
        self.assertIn("dúvidas gerais", payload["messages"][0]["content"])
        self.assertIn(history[0]["content"], payload["messages"][-2]["content"])
        self.assertEqual(payload["messages"][-2]["role"], "user")
        self.assertEqual(payload["messages"][-1]["content"], "Como funciona a separação centrífuga?")

    def test_provider_cannot_override_a_grounded_replay_value(self):
        with patch("ai_assistant._configuration", return_value=("test-key", "https://provider.invalid/v1/chat/completions", "test-model")), \
             patch("ai_assistant.urlopen") as provider:
            result = ai_assistant.answer_question(CONTEXT, "Qual é a pressão apresentada do P-TPT?", [])

        provider.assert_not_called()
        self.assertEqual(result["answer_source"], "local")
        self.assertIn("255.0 bar", result["content"])

    def test_chat_falls_back_cleanly_when_provider_is_unavailable(self):
        with patch("ai_assistant._configuration", return_value=("test-key", "https://provider.invalid/v1/chat/completions", "test-model")), \
             patch("ai_assistant.urlopen", side_effect=TimeoutError):
            result = ai_assistant.answer_question(CONTEXT, "Como funciona a separação centrífuga?", [])

        self.assertEqual(result["answer_source"], "fallback")
        self.assertEqual(result["mode"], "demonstracao")
        self.assertIn("provedor generativo está indisponível", result["content"])

    def test_reliability_uses_responses_api_without_storing_response(self):
        with patch(
            "ai_assistant._configuration",
            return_value=("test-key", "https://api.openai.com/v1/responses", "test-model"),
        ), patch(
            "ai_assistant.urlopen",
            return_value=self.FakeResponsesResponse(),
        ) as urlopen:
            result = ai_assistant.analyze_reliability(CONTEXT)

        self.assertEqual(result["mode"], "generativa")
        self.assertEqual(result["content"], "Análise de confiabilidade.")
        request = urlopen.call_args.args[0]
        payload = json.loads(request.data)
        self.assertEqual(payload["model"], "test-model")
        self.assertFalse(payload["store"])
        self.assertEqual(payload["max_output_tokens"], 1000)
        self.assertEqual(payload["input"][0]["role"], "system")
        self.assertIn("WELL-00024", payload["input"][1]["content"])


class APIContextTests(unittest.TestCase):
    def test_context_derives_fault_history_dates_from_episode_events(self):
        well = wells()["default"]
        episode_id = episodes(well)[0]["id"]
        data = main.get_well(well)["episodes"][episode_id][0]
        middle = len(data) // 2
        context = build_ai_context(ReportRequest(
            well=well,
            episode_id=episode_id,
            simulation_events=[
                {"tipo": "falha", "indice": 0, "modo": "desconexao"},
                {"tipo": "retorno", "indice": middle},
                {"tipo": "falha", "indice": middle, "modo": "deriva"},
            ],
        ))
        self.assertEqual(len(context["simulation_history"]), 2)
        self.assertEqual(context["simulation_history"][0], {
            "number": 1,
            "mode": "desconexao",
            "started_at": str(data.timestamp.iloc[0]),
            "restored_at": str(data.timestamp.iloc[middle]),
        })
        self.assertEqual(context["simulation_history"][1], {
            "number": 2,
            "mode": "deriva",
            "started_at": str(data.timestamp.iloc[middle]),
            "restored_at": None,
        })

    def test_context_rejects_out_of_range_simulation_events(self):
        well = wells()["default"]
        episode_id = episodes(well)[0]["id"]
        data = main.get_well(well)["episodes"][episode_id][0]
        with self.assertRaises(main.HTTPException) as error:
            build_ai_context(ReportRequest(
                well=well,
                episode_id=episode_id,
                simulation_events=[
                    {"tipo": "falha", "indice": len(data), "modo": "desconexao"},
                ],
            ))
        self.assertEqual(error.exception.status_code, 422)

    def test_context_reconstructs_selected_simulated_failure(self):
        well = wells()["default"]
        episode_id = episodes(well)[0]["id"]
        context = build_ai_context(ReportRequest(
            well=well,
            episode_id=episode_id,
            failure_mode="desconexao",
            failure_index=5,
            current_index=5,
        ))
        self.assertEqual(context["simulation"]["mode"], "desconexao")
        self.assertTrue(context["simulation"]["active_at_selected_point"])
        self.assertEqual(context["current_sample"]["status"], "sem_sinal")
        self.assertEqual(context["current_sample"]["origin"], "virtual")
        self.assertIsNone(context["current_sample"]["physical_reading_bar"])
        self.assertIsNotNone(context["current_sample"]["displayed_pressure_bar"])
        self.assertIsInstance(context["current_sample"]["missing_inputs"], list)
        self.assertEqual(
            set(context["current_sample"]["input_signals_bar"]),
            {"P-ANULAR", "P-MON-CKP", "P-JUS-CKGL"},
        )

    def test_reliability_endpoint_returns_demonstration_analysis(self):
        well = wells()["default"]
        episode_id = episodes(well)[0]["id"]
        request = SimpleNamespace(client=SimpleNamespace(host="127.0.0.1"))
        result = main.ai_reliability(
            ReportRequest(well=well, episode_id=episode_id),
            request,
        )
        self.assertEqual(result["mode"], "demonstracao")
        self.assertIn("cobertura observada", result["content"])


if __name__ == "__main__":
    unittest.main()
