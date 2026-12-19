"use client";

import { useState, type ReactNode } from "react";

/**
 * The landing page's two switches, its only JavaScript. Everything they show
 * is already in the page from the server; they only choose which part is
 * visible.
 */

/** The three numbers on the sample card: each shows its own picture and line below (design metricPick). */
export function MetricSwitch({ label, metrics }: { label: string; metrics: { name: string; value: string; panel: ReactNode }[] }) {
  const [open, setOpen] = useState(0);
  return (
    <>
      <div className="lpMetrics" role="group" aria-label={label}>
        {metrics.map((metric, index) => (
          <button type="button" key={metric.name} aria-pressed={index === open} onClick={() => setOpen(index)}>
            {metric.name}
            <b>{metric.value}</b>
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {metrics.map((metric, index) => (
          <div key={metric.name} hidden={index !== open}>
            {metric.panel}
          </div>
        ))}
      </div>
    </>
  );
}

/** "From scattered links to a client report": three steps beside an example of each (design lpSwitch). */
export function StepSwitch({ steps }: { steps: { title: string; text: string; panel: ReactNode }[] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="lpCols">
      <div className="lpSteps">
        {steps.map((step, index) => (
          <button type="button" key={step.title} aria-expanded={index === open} aria-controls={`impact-step-${index}`} onClick={() => setOpen(index)}>
            <span>0{index + 1}</span>
            {step.title}
            <small>{step.text}</small>
          </button>
        ))}
      </div>
      <div className="lpDemo">
        <div className="lpExample" aria-live="polite">
          {steps.map((step, index) => (
            <div key={step.title} id={`impact-step-${index}`} hidden={index !== open}>
              {step.panel}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
