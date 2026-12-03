import type { ComponentType, SVGProps } from "react";

import {
  Check,
  Code,
  Layers,
  PenLine,
  Search,
  Target,
  UserCheck,
} from "./icons";

export type PipelinePhase = "idle" | "running" | "done" | "error";

type StepIcon = ComponentType<SVGProps<SVGSVGElement>>;

interface AgentStep {
  label: string;
  hint: string;
  Icon: StepIcon;
}

export const AGENT_STEPS: AgentStep[] = [
  {
    label: "Read your sources",
    hint: "Opening the GitHub repo and website you shared",
    Icon: Search,
  },
  {
    label: "Understand the code",
    hint: "Mapping the stack, features, and structure",
    Icon: Code,
  },
  {
    label: "Collect the facts",
    hint: "Merging everything into one verified project brief",
    Icon: Layers,
  },
  {
    label: "Choose the angles",
    hint: "Picking the strongest result-first points",
    Icon: Target,
  },
  {
    label: "Write the entry",
    hint: "Drafting the title, summary, and three bullets",
    Icon: PenLine,
  },
  {
    label: "Recruiter check",
    hint: "Tightening wording and flagging missing numbers",
    Icon: UserCheck,
  },
];

type StepState = "idle" | "active" | "done" | "error";

function getStepState(index: number, phase: PipelinePhase, activeStep: number): StepState {
  if (phase === "done") {
    return "done";
  }
  if (phase === "error") {
    if (index < activeStep) return "done";
    if (index === activeStep) return "error";
    return "idle";
  }
  if (phase === "running") {
    if (index < activeStep) return "done";
    if (index === activeStep) return "active";
    return "idle";
  }
  return "idle";
}

const STATE_LABELS: Record<StepState, string> = {
  idle: "Queued",
  active: "Working",
  done: "Done",
  error: "Stopped",
};

interface PipelineProps {
  phase: PipelinePhase;
  activeStep: number;
}

export function Pipeline({ phase, activeStep }: PipelineProps) {
  return (
    <ol className="pipeline" aria-label="Agent pipeline">
      {AGENT_STEPS.map((step, index) => {
        const state = getStepState(index, phase, activeStep);
        const Icon = step.Icon;
        return (
          <li
            key={step.label}
            className={`pipeline-step is-${state}`}
            aria-current={state === "active" ? "step" : undefined}
          >
            <span className="pipeline-rail" aria-hidden="true" />
            <span className="pipeline-node" aria-hidden="true">
              {state === "done" ? <Check /> : <Icon />}
            </span>
            <span className="pipeline-text">
              <strong>{step.label}</strong>
              <span>{step.hint}</span>
            </span>
            <span className="pipeline-state">
              {state === "active" ? <span className="pipeline-spinner" aria-hidden="true" /> : null}
              {STATE_LABELS[state]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
