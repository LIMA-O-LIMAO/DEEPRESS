import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  disposeTwinScene, hasVisibleParents, makeTwinScene, pickTwinObject, syncTwinScene,
  TWIN_EQUIPMENT, TWIN_LAYERS, TWIN_VIEWS,
} from "./twinScene.js";
import {
  formatPressure, getSensorHistory, getTwinEstimate, getTwinSensors, INSTRUMENT_STATUS,
} from "./twinTelemetry.js";
import { layoutTwinCallouts } from "./twinCallouts.js";
import "./twin.css";

const defaultLayers = Object.fromEntries(TWIN_LAYERS.map(({ id }) => [id, true]));
const defaultView = TWIN_VIEWS[0];
const markers = [
  ["ok", "Disponível"],
  ["simulated", "Falha simulada"],
  ["divergencia", "Divergência"],
  ["sem_sinal", "Sem sinal"],
  ["virtual", "Estimativa virtual"],
];

function setCameraPose(camera, controls, pose) {
  const target = new THREE.Vector3(...pose.target);
  const padding = Math.max(1, 1.18 / camera.aspect);
  const offset = new THREE.Vector3(...pose.offset).multiplyScalar(padding);
  camera.position.copy(target).add(offset);
  controls.target.copy(target);
  controls.update();
}

function startViewer(viewport, onPick, onViewerError, onProjectHotspots) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const model = makeTwinScene();
  const { scene } = model;
  const camera = new THREE.PerspectiveCamera(41, 1, 0.1, 100);
  const canvas = renderer.domElement;
  const controls = new OrbitControls(camera, canvas);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frameId = null;
  let pointerStart = null;
  let transition = null;
  let responsivePose = defaultView;
  let lostContext = false;
  let disposed = false;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  canvas.className = "twin-canvas";
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "Modelo 3D. Setas movem a câmera. Ctrl e setas giram a câmera.");
  viewport.appendChild(canvas);

  controls.enableDamping = true;
  controls.dampingFactor = 0.14;
  controls.minDistance = 1.6;
  controls.maxDistance = 52;
  controls.maxPolarAngle = Math.PI * 0.75;
  controls.listenToKeyEvents(canvas);

  function projectHotspots() {
    const point = new THREE.Vector3();
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    const projected = [];
    for (const [tag, { marker }] of model.hotspots) {
      marker.getWorldPosition(point).project(camera);
      projected.push({
        tag,
        x: ((point.x + 1) / 2) * viewport.clientWidth,
        y: ((1 - point.y) / 2) * viewport.clientHeight,
        visible: hasVisibleParents(marker) && point.z >= -1 && point.z <= 1
          && point.x >= -1.1 && point.x <= 1.1 && point.y >= -1.1 && point.y <= 1.1,
      });
    }
    onProjectHotspots(projected, viewport.clientWidth, viewport.clientHeight);
  }

  function render(time) {
    frameId = null;
    if (transition) {
      const progress = Math.max(0, Math.min(1, (time - transition.start) / 360));
      const eased = 1 - (1 - progress) ** 3;
      camera.position.lerpVectors(transition.fromPosition, transition.toPosition, eased);
      controls.target.lerpVectors(transition.fromTarget, transition.toTarget, eased);
      if (progress >= 1) transition = null;
    }
    controls.update();
    for (const { halo } of model.hotspots.values()) halo.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);
    projectHotspots();
    if (transition) draw();
  }

  function draw() {
    if (frameId === null && !lostContext && !disposed) frameId = requestAnimationFrame(render);
  }

  function handleResize(width, height) {
    if (width <= 0 || height <= 0) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (responsivePose) {
      transition = null;
      setCameraPose(camera, controls, responsivePose);
    }
    projectHotspots();
    draw();
  }

  const observer = new ResizeObserver(([entry]) => handleResize(entry.contentRect.width, entry.contentRect.height));
  observer.observe(viewport);
  handleResize(viewport.clientWidth, viewport.clientHeight);

  function beginInteraction() {
    transition = null;
    responsivePose = null;
  }

  function handlePointerDown(event) {
    if (event.isPrimary && event.button === 0) pointerStart = [event.clientX, event.clientY];
  }

  function clearPointer() {
    pointerStart = null;
  }

  function handlePointerUp(event) {
    const from = pointerStart;
    clearPointer();
    if (!from || Math.hypot(event.clientX - from[0], event.clientY - from[1]) > 5) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) return;
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
    raycaster.setFromCamera(pointer, camera);
    const picked = pickTwinObject(model, raycaster);
    if (picked) onPick(picked);
  }

  function handleContextLost(event) {
    event.preventDefault();
    lostContext = true;
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    onViewerError("O navegador interrompeu a renderização 3D. A instrumentação e as leituras continuam disponíveis.");
  }

  function handleContextRestored() {
    lostContext = false;
    onViewerError("");
    draw();
  }

  controls.addEventListener("change", draw);
  controls.addEventListener("start", beginInteraction);
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", clearPointer);
  canvas.addEventListener("webglcontextlost", handleContextLost);
  canvas.addEventListener("webglcontextrestored", handleContextRestored);

  return {
    model,
    draw,
    goTo(pose, instant = false) {
      responsivePose = pose;
      transition = null;
      if (instant || reducedMotion.matches) {
        setCameraPose(camera, controls, pose);
      } else {
        const toTarget = new THREE.Vector3(...pose.target);
        const padding = Math.max(1, 1.18 / camera.aspect);
        const toPosition = toTarget.clone().add(new THREE.Vector3(...pose.offset).multiplyScalar(padding));
        transition = { start: performance.now(), fromPosition: camera.position.clone(), fromTarget: controls.target.clone(), toPosition, toTarget };
      }
      draw();
    },
    zoom(inward) {
      beginInteraction();
      if (inward) controls.dollyIn(0.82);
      else controls.dollyOut(0.82);
      controls.update();
      draw();
    },
    dispose() {
      disposed = true;
      if (frameId !== null) cancelAnimationFrame(frameId);
      observer.disconnect();
      controls.removeEventListener("change", draw);
      controls.removeEventListener("start", beginInteraction);
      controls.dispose();
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointercancel", clearPointer);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);
      disposeTwinScene(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

function SensorHistory({ rows, tag, onSelectTime }) {
  return (
    <details className="twin-history">
      <summary>Últimas leituras · {tag}</summary>
      <div className="twin-history-wrap">
        <table>
          <thead><tr><th scope="col">Instante</th><th scope="col">Leitura</th>{tag === "P-TPT" && <th scope="col">Estimativa</th>}</tr></thead>
          <tbody>
            {rows.map(({ index, timestamp, reading, estimate }) => (
              <tr key={index}>
                <th scope="row">
                  {onSelectTime ? (
                    <button type="button" aria-label={`Ir ao instante ${timestamp}`} onClick={() => onSelectTime(index)}>{timestamp.slice(11, 19)}</button>
                  ) : <time dateTime={timestamp.replace(" ", "T")}>{timestamp.slice(11, 19)}</time>}
                </th>
                <td>{formatPressure(reading, "—")}</td>
                {tag === "P-TPT" && <td>{formatPressure(estimate, "—")}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default function Twin({ ep, i, selectedTag: activeTag, onSelectTag, onSelectTime, simulation }) {
  const viewportRef = useRef(null);
  const viewerRef = useRef(null);
  const pickRef = useRef(null);
  const overlayRefs = useRef(new Map());
  const connectorRefs = useRef(new Map());
  const [localTag, setLocalTag] = useState("P-TPT");
  const [viewerError, setViewerError] = useState("");
  const [viewId, setViewId] = useState(defaultView.id);
  const [layers, setLayers] = useState(defaultLayers);
  const [isolated, setIsolated] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState(null);
  const canView = !viewerError;
  const simulated = Boolean(simulation?.active);

  const sensors = useMemo(() => getTwinSensors(ep, i, simulated), [ep, i, simulated]);
  const selected = sensors.find(({ tag }) => tag === (activeTag ?? localTag)) ?? sensors[0];
  const selectedTag = selected.tag;
  const estimate = useMemo(() => getTwinEstimate(ep, i), [ep, i]);
  const history = useMemo(() => getSensorHistory(ep, i, selectedTag), [ep, i, selectedTag]);
  const equipment = TWIN_EQUIPMENT.find(({ id }) => id === selectedEquipment);
  const visibleEquipment = equipment && layers[equipment.layer] && !isolated ? equipment : null;
  const instrumentStatus = INSTRUMENT_STATUS[selected.status];

  function selectSensor(tag) {
    setSelectedEquipment(null);
    setLocalTag(tag);
    onSelectTag?.(tag);
  }

  useEffect(() => {
    pickRef.current = ({ sensorTag, equipmentId }) => {
      if (sensorTag) selectSensor(sensorTag);
      else {
        setIsolated(false);
        setSelectedEquipment(equipmentId);
      }
    };
  });

  useEffect(() => {
    if (activeTag) setSelectedEquipment(null);
  }, [activeTag]);

  useEffect(() => {
    let viewer;
    try {
      viewer = startViewer(viewportRef.current, (picked) => pickRef.current?.(picked), setViewerError, (points, width, height) => {
        const measured = points.map((point) => {
          const label = overlayRefs.current.get(point.tag);
          return { ...point, width: label?.offsetWidth ?? 0, height: label?.offsetHeight ?? 0 };
        });
        const positions = new Map(layoutTwinCallouts(measured, width, height).map((item) => [item.tag, item]));
        for (const [tag, label] of overlayRefs.current) {
          const item = positions.get(tag);
          const connector = connectorRefs.current.get(tag);
          label.style.visibility = item ? "visible" : "hidden";
          if (connector) connector.style.visibility = item ? "visible" : "hidden";
          if (!item) continue;
          label.style.left = `${item.x}px`;
          label.style.top = `${item.y}px`;
          if (connector) {
            const line = connector.querySelector("line");
            const dot = connector.querySelector("circle");
            line.setAttribute("x1", item.ax);
            line.setAttribute("y1", item.ay);
            line.setAttribute("x2", item.ex);
            line.setAttribute("y2", item.ey);
            dot.setAttribute("cx", item.ax);
            dot.setAttribute("cy", item.ay);
          }
        }
      });
    } catch {
      setViewerError("Visualização 3D indisponível neste navegador. A instrumentação e as leituras continuam disponíveis.");
      return undefined;
    }
    viewerRef.current = viewer;
    return () => {
      viewerRef.current = null;
      viewer.dispose();
    };
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    syncTwinScene(viewer.model, { layers, sensors, selectedTag, selectedEquipment: visibleEquipment?.id, isolated, estimate, viewId });
    viewer.draw();
  }, [layers, sensors, selectedTag, visibleEquipment, isolated, estimate, viewId]);

  useEffect(() => {
    if (!isolated) return;
    viewerRef.current?.goTo({ target: selected.position, offset: [1.9, 0.8, 2.6] });
  }, [isolated, selected.position]);

  function changeView(nextId, instant = false) {
    const view = TWIN_VIEWS.find(({ id }) => id === nextId) ?? defaultView;
    setViewId(view.id);
    setIsolated(false);
    if (view.layer) setLayers((current) => ({ ...current, [view.layer]: true }));
    viewerRef.current?.goTo(view, instant);
  }

  function toggleIsolation() {
    if (isolated) {
      changeView(viewId);
      return;
    }
    setSelectedEquipment(null);
    setLayers((current) => ({ ...current, [selected.layer]: true, sensors: true }));
    setIsolated(true);
  }

  function toggleLayer(id) {
    if (isolated) changeView(viewId, true);
    setLayers((current) => ({ ...current, [id]: !current[id] }));
  }

  return (
    <div className="twin-viewer twin-industrial">
      <div className={`twin-scene-wrap${canView ? "" : " twin-stage-failed"}`}>
        <div className="twin-scene-title">
          <span>{ep.poco}</span>
          <small>{simulated ? "Replay com falha simulada" : "Replay histórico"}</small>
        </div>
        <span className="twin-model-caption">Geometria conceitual · sem escala</span>
        <div className="twin-viewport" ref={viewportRef}>
          <div className="twin-sensor-overlay" role="group" aria-label="Instrumentos localizados no gêmeo digital" hidden={!canView}>
            <svg className="twin-sensor-connectors" aria-hidden="true" focusable="false">
              {[...sensors.map((sensor) => ({ tag: sensor.tag, tone: sensor.alerted ? "alert" : sensor.highlight })), { tag: "P-TPT-V", tone: "virtual" }].map(({ tag, tone }) => (
                <g key={tag} className={`twin-sensor-connector ${tone}`} ref={(node) => node ? connectorRefs.current.set(tag, node) : connectorRefs.current.delete(tag)}>
                  <line /><circle r="2.5" />
                </g>
              ))}
            </svg>
            {sensors.map((sensor) => (
              <button
                type="button"
                key={sensor.tag}
                ref={(node) => node ? overlayRefs.current.set(sensor.tag, node) : overlayRefs.current.delete(sensor.tag)}
                className={`twin-sensor-callout ${sensor.alerted ? "alert" : sensor.highlight}${selectedTag === sensor.tag ? " selected" : ""}`}
                data-sensor={sensor.tag}
                aria-pressed={selectedTag === sensor.tag}
                aria-label={`${sensor.tag}: ${formatPressure(sensor.value, "sem leitura")}; ${sensor.alerted ? "alerta, " : ""}${INSTRUMENT_STATUS[sensor.status].label}${sensor.simulated ? ", simulação" : ""}`}
                title={`${sensor.description}${sensor.simulated ? " · falha simulada" : ""}`}
                onClick={() => selectSensor(sensor.tag)}
              >
                <span><i className={`twin-indicator ${sensor.alerted ? "divergencia" : sensor.highlight}`} aria-hidden="true" />{sensor.tag}</span>
                <strong>{formatPressure(sensor.value, "—")}</strong>
                {sensor.simulated && <small>Simulação</small>}
              </button>
            ))}
            <button
              type="button"
              ref={(node) => node ? overlayRefs.current.set("P-TPT-V", node) : overlayRefs.current.delete("P-TPT-V")}
              className={`twin-sensor-callout virtual${selectedTag === "P-TPT" ? " selected" : ""}`}
              data-sensor="P-TPT-V"
              aria-pressed={selectedTag === "P-TPT"}
              aria-label={`Estimativa virtual do P-TPT: ${formatPressure(estimate.estimate, "indisponível")}`}
              title="Estimativa experimental do sensor virtual P-TPT"
              onClick={() => selectSensor("P-TPT")}
            >
              <span><i className="twin-indicator virtual" aria-hidden="true" />P-TPT virtual</span>
              <strong>{formatPressure(estimate.estimate, "—")}</strong>
            </button>
          </div>
        </div>
        {viewerError && (
          <div className="twin-stage-fallback">
            <p role="status">{viewerError}</p>
            <ul aria-label="Estrutura conceitual do poço">
              <li>Plataforma</li>
              <li>Árvore submarina</li>
              <li>Coluna e revestimentos</li>
            </ul>
          </div>
        )}
        <div className="twin-actions" aria-label="Controles do modelo 3D">
          <label>
            <span>Perspectiva</span>
            <select
              aria-label="Perspectiva do modelo 3D"
              value={viewId}
              onChange={({ target }) => changeView(target.value)}
              disabled={!canView}
            >
              {TWIN_VIEWS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <div className="twin-camera-controls" role="group" aria-label="Ajustes de câmera">
            <button type="button" disabled={!canView} onClick={() => viewerRef.current?.zoom(false)} aria-label="Afastar câmera">−</button>
            <button type="button" disabled={!canView} onClick={() => viewerRef.current?.zoom(true)} aria-label="Aproximar câmera">+</button>
            <button type="button" disabled={!canView} onClick={() => changeView(defaultView.id)}>Restaurar câmera</button>
          </div>
        </div>
      </div>

      <div className="twin-layer-bar">
        <details className="twin-layers">
          <summary>Camadas</summary>
          <div className="twin-layer-options">
            {TWIN_LAYERS.map(({ id, label }) => (
              <label key={id}><input type="checkbox" checked={layers[id]} onChange={() => toggleLayer(id)} disabled={!canView} />{label}</label>
            ))}
          </div>
        </details>
        <button type="button" disabled={!canView} aria-pressed={isolated} onClick={toggleIsolation}>
          {isolated ? "Encerrar isolamento" : "Isolar sensor"}
        </button>
        <details className="twin-equipment">
          <summary>Equipamentos</summary>
          <div className="twin-layer-options">
            {TWIN_EQUIPMENT.map(({ id, label, view }) => (
              <button type="button" key={id} aria-pressed={id === visibleEquipment?.id} onClick={() => {
                changeView(view);
                setSelectedEquipment(id);
              }}>{label}</button>
            ))}
          </div>
        </details>
        <p>Arraste para orbitar · role para aproximar</p>
      </div>

      <ul className="twin-legend" aria-label="Legenda do gêmeo digital">
        {markers.map(([type, label]) => <li key={type}><i className={`twin-indicator ${type}`} aria-hidden="true" />{label}</li>)}
      </ul>

      <details className="twin-reading-details">
        <summary>Detalhes e histórico · {selectedTag}</summary>
        <div className="twin-sensor-context">
          {visibleEquipment ? (
            <>
              <p className="twin-context-kicker">Equipamento selecionado</p>
              <strong>{visibleEquipment.label}</strong>
              <p>{visibleEquipment.description}</p>
              <button type="button" onClick={() => setSelectedEquipment(null)}>Voltar ao sensor {selectedTag}</button>
            </>
          ) : (
            <>
              <p className="twin-context-kicker">Instrumento de pressão</p>
              <div className="twin-context-heading">
                <strong>{selectedTag}</strong>
                <span><i className={`twin-indicator ${selected.highlight}`} aria-hidden="true" />{instrumentStatus.label}</span>
              </div>
              <p>{selected.description}</p>
              <dl className="twin-context-values">
                <div><dt>{selected.simulated ? "Leitura simulada" : "Leitura histórica"}</dt><dd>{formatPressure(selected.value)}</dd></div>
                {selectedTag === "P-TPT" && (
                  <>
                    <div><dt>Estimativa do modelo</dt><dd>{formatPressure(estimate.estimate, "Indisponível")}</dd></div>
                    <div><dt>Faixa empírica</dt><dd>{estimate.bounds ? estimate.bounds.map((limit) => formatPressure(limit)).join(" a ") : "Indisponível"}</dd></div>
                    <div><dt>Estado da estimativa</dt><dd className="twin-estimate-state">{estimate.state}</dd></div>
                  </>
                )}
              </dl>
              {selectedTag === "P-TPT" && estimate.conditions.length > 0 && (
                <ul className="twin-confidence">{estimate.conditions.map((condition) => <li key={condition}>{condition}</li>)}</ul>
              )}
              <time dateTime={ep.t[i].replace(" ", "T")}>Dados do instante {ep.t[i].replace("T", " · ")}</time>
              {selected.simulated && <p className="twin-simulated-note">{simulation.label || "Falha simulada ativa"}{simulation.time ? ` · desde ${simulation.time.slice(11, 19)}` : ""}</p>}
              <SensorHistory rows={history} tag={selectedTag} onSelectTime={onSelectTime} />
            </>
          )}
        </div>
      </details>
    </div>
  );
}
