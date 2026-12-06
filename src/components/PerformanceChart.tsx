import React from 'react';
import { FlightModConfig, getEffectiveFuelValues } from '../mod/nmsFlightMod';

interface PerformanceChartProps {
  config: FlightModConfig;
}

export const PerformanceChart: React.FC<PerformanceChartProps> = ({ config }) => {
  // Simulate 0 -> 10 seconds of forward jetpack boost comparing Vanilla NMS vs AeroSkim Build
  const steps = 20;
  const maxTime = 10;

  const aeroPoints: { t: number; speed: number }[] = [];
  const vanillaPoints: { t: number; speed: number }[] = [];

  let aeroV = 0;
  let vanV = 0;
  const dt = maxTime / steps;

  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const ignMult = t < config.ignitionTime ? config.ignitionForce / 60 : 1;
    aeroV = Math.min(config.maxCruiseSpeed, aeroV + config.forwardThrust * 0.55 * ignMult * dt);
    vanV = Math.min(8.5, vanV + 18 * dt);
    aeroPoints.push({ t, speed: aeroV });
    vanillaPoints.push({ t, speed: vanV });
  }

  const maxSpeedAxis = Math.max(40, config.maxCruiseSpeed * 1.15, config.rocketBootsMaxSpeed);
  const w = 540;
  const h = 150;
  const padL = 38;
  const padR = 16;
  const padT = 14;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const toX = (t: number) => padL + (t / maxTime) * plotW;
  const toY = (v: number) => padT + plotH - (v / maxSpeedAxis) * plotH;

  const aeroPath = aeroPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.t).toFixed(1)} ${toY(p.speed).toFixed(1)}`)
    .join(' ');

  const vanPath = vanillaPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.t).toFixed(1)} ${toY(p.speed).toFixed(1)}`)
    .join(' ');

  const boomY = toY(Math.min(maxSpeedAxis, config.sonicBoomThreshold));
  const fuel = getEffectiveFuelValues(config);

  return (
    <div className="border border-slate-800 bg-[#0B0F19] rounded-md p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Acceleration Curve &amp; Sonic Threshold
          </h3>
          <p className="text-xs text-slate-400">
            Horizontal velocity profile over 10s continuous thrust vs vanilla jetpack baseline
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-cyan-400">— AeroSkim ({config.maxCruiseSpeed} u/s)</span>
          <span className="text-slate-400">-- Vanilla (8.5 u/s)</span>
          {config.sonicBoomEnabled && (
            <span className="text-amber-400">· Boom ({config.sonicBoomThreshold} u/s)</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-center">
        <div className="lg:col-span-3">
          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="w-full h-36 overflow-visible"
            role="img"
            aria-label="Acceleration comparison curve"
          >
            {/* Grid lines */}
            {[0, 0.5, 1].map((ratio) => {
              const gy = padT + plotH * ratio;
              const val = Math.round(maxSpeedAxis * (1 - ratio));
              return (
                <g key={ratio}>
                  <line
                    x1={padL}
                    y1={gy}
                    x2={w - padR}
                    y2={gy}
                    stroke="#1E293B"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 6}
                    y={gy + 3}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Sonic Boom Threshold */}
            {config.sonicBoomEnabled && (
              <line
                x1={padL}
                y1={boomY}
                x2={w - padR}
                y2={boomY}
                stroke="#F59E0B"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0.7"
              />
            )}

            {/* Vanilla Baseline */}
            <path
              d={vanPath}
              fill="none"
              stroke="#64748B"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />

            {/* AeroSkim Curve */}
            <path d={aeroPath} fill="none" stroke="#06B6D4" strokeWidth="2.2" />

            {/* X-axis ticks */}
            {[0, 2, 4, 6, 8, 10].map((sec) => (
              <text
                key={sec}
                x={toX(sec)}
                y={h - 6}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {sec}s
              </text>
            ))}
          </svg>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5 text-xs border-t lg:border-t-0 lg:border-l border-slate-800 pt-3 lg:pt-0 lg:pl-4">
          <div>
            <div className="text-slate-400">Surge Top Speed</div>
            <div className="font-mono text-base font-semibold text-amber-300">
              {config.rocketBootsMaxSpeed} u/s
            </div>
          </div>
          <div>
            <div className="text-slate-400">Air Brake Response</div>
            <div className="font-mono text-base font-semibold text-slate-100">
              {config.airBrake.toFixed(1)}×
            </div>
          </div>
          <div>
            <div className="text-slate-400">Horizontal Drain</div>
            <div className="font-mono text-base font-semibold text-cyan-400">
              {fuel.drainHorizontal.toFixed(2)}×
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
