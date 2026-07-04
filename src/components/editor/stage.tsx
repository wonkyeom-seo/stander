"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { Person, PersonState, StageSettings } from "@/lib/types";

const WIDTH = 1600;
const HEIGHT = 900;

interface Props {
  people: Person[];
  formation: Record<string, PersonState>;
  stage: StageSettings;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onMove: (next: Record<string, PersonState>) => void;
  editable: boolean;
}

interface DragState {
  startX: number;
  startY: number;
  original: Record<string, PersonState>;
}

interface SelectionBox {
  startX: number;
  startY: number;
  x: number;
  y: number;
}

export function Stage({
  people,
  formation,
  stage,
  selectedIds,
  onSelectionChange,
  onMove,
  editable,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: WIDTH / 2, y: HEIGHT / 2 });
  const [preview, setPreview] = useState<Record<string, PersonState> | null>(
    null,
  );
  const [drag, setDrag] = useState<DragState | null>(null);
  const [selectionBox, setSelectionBox] = useState<SelectionBox | null>(null);
  const [panning, setPanning] = useState<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
  } | null>(null);

  useEffect(() => {
    setPreview(null);
  }, [formation]);

  const viewWidth = WIDTH / zoom;
  const viewHeight = HEIGHT / zoom;
  const viewBox = `${pan.x - viewWidth / 2} ${pan.y - viewHeight / 2} ${viewWidth} ${viewHeight}`;
  const visibleFormation = preview ?? formation;
  const sortedPeople = useMemo(
    () => [...people].sort((a, b) => a.order - b.order),
    [people],
  );

  function toSvgPoint(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const matrix = svg.getScreenCTM();
    return matrix ? point.matrixTransform(matrix.inverse()) : { x: 0, y: 0 };
  }

  function snap(value: number, axis: "x" | "y") {
    const max = axis === "x" ? WIDTH : HEIGHT;
    if (!stage.snapToGrid) return value;
    const spacing = max / stage.gridSize;
    return Math.round(value / spacing) * spacing;
  }

  function startPersonDrag(
    event: ReactPointerEvent<SVGGElement>,
    personId: string,
  ) {
    if (!editable) return;
    event.stopPropagation();
    const nextSelection = event.shiftKey
      ? new Set(selectedIds)
      : selectedIds.has(personId)
        ? new Set(selectedIds)
        : new Set<string>();
    if (event.shiftKey && nextSelection.has(personId)) {
      nextSelection.delete(personId);
    } else {
      nextSelection.add(personId);
    }
    if (!nextSelection.size) nextSelection.add(personId);
    onSelectionChange(nextSelection);
    const point = toSvgPoint(event.clientX, event.clientY);
    setDrag({
      startX: point.x,
      startY: point.y,
      original: structuredClone(formation),
    });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (panning) {
      const scaleX = viewWidth / event.currentTarget.clientWidth;
      const scaleY = viewHeight / event.currentTarget.clientHeight;
      setPan({
        x: panning.panX - (event.clientX - panning.clientX) * scaleX,
        y: panning.panY - (event.clientY - panning.clientY) * scaleY,
      });
      return;
    }
    const point = toSvgPoint(event.clientX, event.clientY);
    if (drag) {
      const dx = point.x - drag.startX;
      const dy = point.y - drag.startY;
      const next = structuredClone(drag.original);
      selectedIds.forEach((id) => {
        const original = drag.original[id];
        if (!original) return;
        next[id] = {
          ...original,
          x: Math.max(0, Math.min(1, snap(original.x * WIDTH + dx, "x") / WIDTH)),
          y: Math.max(
            0,
            Math.min(1, snap(original.y * HEIGHT + dy, "y") / HEIGHT),
          ),
        };
      });
      setPreview(next);
    } else if (selectionBox) {
      setSelectionBox({ ...selectionBox, x: point.x, y: point.y });
    }
  }

  function handlePointerUp() {
    if (drag && preview) onMove(preview);
    if (selectionBox) {
      const left = Math.min(selectionBox.startX, selectionBox.x);
      const right = Math.max(selectionBox.startX, selectionBox.x);
      const top = Math.min(selectionBox.startY, selectionBox.y);
      const bottom = Math.max(selectionBox.startY, selectionBox.y);
      onSelectionChange(
        new Set(
          people
            .filter((person) => {
              const state = formation[person.id];
              if (!state?.active) return false;
              const x = state.x * WIDTH;
              const y = state.y * HEIGHT;
              return x >= left && x <= right && y >= top && y <= bottom;
            })
            .map((person) => person.id),
        ),
      );
    }
    setDrag(null);
    setSelectionBox(null);
    setPanning(null);
  }

  function handleBackgroundDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (!editable) return;
    if (event.altKey || event.button === 1) {
      setPanning({
        clientX: event.clientX,
        clientY: event.clientY,
        panX: pan.x,
        panY: pan.y,
      });
      return;
    }
    const point = toSvgPoint(event.clientX, event.clientY);
    onSelectionChange(new Set());
    setSelectionBox({
      startX: point.x,
      startY: point.y,
      x: point.x,
      y: point.y,
    });
  }

  const selectionRect = selectionBox
    ? {
        x: Math.min(selectionBox.startX, selectionBox.x),
        y: Math.min(selectionBox.startY, selectionBox.y),
        width: Math.abs(selectionBox.x - selectionBox.startX),
        height: Math.abs(selectionBox.y - selectionBox.startY),
      }
    : null;

  return (
    <section className="stage-card" data-testid="stage">
      <div className="stage-toolbar">
        <div>
          <span className="stage-kicker">STAGE</span>
          <strong>객석 기준</strong>
        </div>
        <div className="zoom-controls">
          <button
            className="icon-button"
            onClick={() => setZoom((value) => Math.max(0.6, value - 0.2))}
            title="축소"
          >
            <Minus size={16} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            className="icon-button"
            onClick={() => setZoom((value) => Math.min(3, value + 0.2))}
            title="확대"
          >
            <Plus size={16} />
          </button>
          <button
            className="icon-button"
            onClick={() => {
              setZoom(1);
              setPan({ x: WIDTH / 2, y: HEIGHT / 2 });
            }}
            title="화면 맞춤"
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>
      <div className="stage-canvas">
        <svg
          ref={svgRef}
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={handleBackgroundDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={(event) => {
            event.preventDefault();
            const direction = event.deltaY < 0 ? 0.12 : -0.12;
            setZoom((value) => Math.max(0.6, Math.min(3, value + direction)));
          }}
        >
          <defs>
            <pattern
              id="small-grid"
              width={WIDTH / stage.gridSize}
              height={HEIGHT / stage.gridSize}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M ${WIDTH / stage.gridSize} 0 L 0 0 0 ${HEIGHT / stage.gridSize}`}
                fill="none"
                stroke="#dad5e2"
                strokeWidth="1"
              />
            </pattern>
            <filter id="token-shadow" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow
                dx="0"
                dy="5"
                stdDeviation="5"
                floodColor="#2c2545"
                floodOpacity=".2"
              />
            </filter>
          </defs>
          <rect width={WIDTH} height={HEIGHT} rx="34" fill="#fbfaf7" />
          <rect
            width={WIDTH}
            height={HEIGHT}
            rx="34"
            fill="url(#small-grid)"
          />
          <path
            d={`M 0 ${HEIGHT - 55} H ${WIDTH}`}
            stroke="#817995"
            strokeWidth="4"
          />
          <text
            x={WIDTH / 2}
            y={HEIGHT - 18}
            textAnchor="middle"
            fill="#817995"
            fontSize="22"
            fontWeight="800"
            letterSpacing="3"
          >
            AUDIENCE
          </text>
          {sortedPeople.map((person) => {
            const state = visibleFormation[person.id];
            if (!state?.active) return null;
            const selected = selectedIds.has(person.id);
            const label =
              stage.displayMode === "name" && person.name.trim()
                ? person.name
                : String(person.number);
            return (
              <g
                key={person.id}
                transform={`translate(${state.x * WIDTH}, ${state.y * HEIGHT})`}
                onPointerDown={(event) => startPersonDrag(event, person.id)}
                className={editable ? "person-token" : undefined}
                data-person-id={person.id}
              >
                {selected && (
                  <circle
                    r="39"
                    fill="none"
                    stroke="#6551d8"
                    strokeWidth="5"
                    strokeDasharray="8 5"
                  />
                )}
                <circle
                  r="29"
                  fill={person.color}
                  stroke="white"
                  strokeWidth="5"
                  filter="url(#token-shadow)"
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="white"
                  fontSize={label.length > 4 ? "13" : "18"}
                  fontWeight="900"
                  pointerEvents="none"
                >
                  {label.slice(0, 7)}
                </text>
              </g>
            );
          })}
          {selectionRect && (
            <rect
              {...selectionRect}
              fill="rgba(101, 81, 216, .12)"
              stroke="#6551d8"
              strokeWidth="3"
              strokeDasharray="10 7"
              pointerEvents="none"
            />
          )}
        </svg>
      </div>
      <div className="stage-hint">
        드래그로 이동 · Shift로 여러 명 선택 · 빈 공간 드래그로 영역 선택 ·
        Alt+드래그로 이동
      </div>
    </section>
  );
}
