import { Fragment, useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";

import { generateProjectDescription } from "../api";
import type { GenerateResponse } from "../types";
import { AGENT_STEPS, Pipeline } from "./Pipeline";
import type { PipelinePhase } from "./Pipeline";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Copy,
  FileText,
  Github,
  Globe,
  PenLine,
  Refresh,
  Search,
  Sparkles,
  UserCheck,
} from "./icons";

const EMPTY_FORM = {
  projectName: "",
  jobRole: "",
  githubUrl: "",
  websiteUrl: "",
  notes: "",
};

const SAMPLE_FORM = {
  projectName: "Match Predictor",
  jobRole: "Machine Learning Engineer",
  githubUrl: "",
  websiteUrl: "",
  notes:
    "Built a web app that predicts Premier League match outcomes. Trained an AdaBoost model on 10 seasons of data and served predictions through a FastAPI endpoint. Used Scikit-learn, Docker, and automated tests. Reached about 68% accuracy on unseen matches.",
};

const FLOW_STEPS = [
  {
    title: "Describe your project",
    hint: "Add a target role and one source",
  },
  {
    title: "Generate the entry",
    hint: "We read, write, and review",
  },
  {
    title: "Review & copy",
    hint: "Fix any [brackets], then paste",
  },
];

type FormState = typeof EMPTY_FORM;
type FieldName = keyof FormState;
type FieldErrors = Partial<Record<FieldName | "sources", string>>;
type FlowState = "idle" | "current" | "done" | "error";

function validateForm(form: FormState): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.projectName.trim()) {
    errors.projectName = "Add the name you use on your resume.";
  }
  if (!form.jobRole.trim()) {
    errors.jobRole = "Tell us which role you're targeting.";
  }
  if (!form.githubUrl.trim() && !form.websiteUrl.trim() && !form.notes.trim()) {
    errors.sources = "Add at least one source: a GitHub link, a website link, or notes.";
  }
  return errors;
}

function getFlowState(index: number, phase: PipelinePhase): FlowState {
  if (phase === "done") {
    if (index < FLOW_STEPS.length - 1) return "done";
    return "current";
  }
  if (phase === "running") {
    if (index === 0) return "done";
    if (index === 1) return "current";
    return "idle";
  }
  if (phase === "error") {
    if (index === 0) return "done";
    if (index === 1) return "error";
    return "idle";
  }
  return index === 0 ? "current" : "idle";
}

function EntryText({ text }: { text: string }) {
  const cleaned = text.replace(/\*\*(.+?)\*\*/g, "$1");
  const chunks = cleaned.split(/(\[[^\]]+\])/g);
  return (
    <>
      {chunks.map((chunk, index) =>
        /^\[[^\]]+\]$/.test(chunk) ? (
          <mark className="token-mark" key={index}>
            {chunk}
          </mark>
        ) : (
          <Fragment key={index}>{chunk}</Fragment>
        ),
      )}
    </>
  );
}

function ResumeEntry({ text }: { text: string }) {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="entry">
      {lines.map((line, index) => {
        if (line.startsWith("- ")) {
          return (
            <p className="entry-bullet" key={index}>
              <span className="entry-dot" aria-hidden="true" />
              <span>
                <EntryText text={line.slice(2)} />
              </span>
            </p>
          );
        }

        if (line.startsWith("*") && line.endsWith("*") && !line.startsWith("**")) {
          return (
            <p className="entry-sub" key={index}>
              {line.slice(1, -1)}
            </p>
          );
        }

        const titleMatch = line.match(/^\*\*(.+?)\*\*\s*(?:\|\s*(.*))?$/);
        if (titleMatch) {
          return (
            <p className="entry-title" key={index}>
              <strong>{titleMatch[1]}</strong>
              {titleMatch[2] ? <span>| {titleMatch[2]}</span> : null}
            </p>
          );
        }

        return (
          <p className="entry-line" key={index}>
            <EntryText text={line} />
          </p>
        );
      })}
    </div>
  );
}

interface WorkspaceProps {
  onBack: () => void;
}

export function Workspace({ onBack }: WorkspaceProps) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [phase, setPhase] = useState<PipelinePhase>("idle");
  const [activeStep, setActiveStep] = useState(0);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [sampleLoaded, setSampleLoaded] = useState(false);

  const resultRef = useRef<HTMLElement>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    if (phase !== "running") {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveStep((current) => Math.min(current + 1, AGENT_STEPS.length - 1));
    }, 4200);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
    },
    [],
  );

  const updateField =
    (field: FieldName) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { value } = event.target;
      setForm((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined, sources: undefined }));
      setSampleLoaded(false);
    };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phase === "running") {
      return;
    }

    const nextErrors = validateForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setPhase("running");
    setActiveStep(0);
    setResult(null);
    setError("");
    setCopied(false);

    try {
      const data = await generateProjectDescription({
        project_name: form.projectName.trim(),
        job_role: form.jobRole.trim(),
        github_url: form.githubUrl.trim() || null,
        website_url: form.websiteUrl.trim() || null,
        project_notes: form.notes.trim() || null,
      });
      setResult(data);
      setActiveStep(AGENT_STEPS.length);
      setPhase("done");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Something went wrong while generating your entry. Try again.",
      );
      setPhase("error");
    }
  };

  const copyEntry = async () => {
    if (!result) {
      return;
    }
    try {
      await navigator.clipboard.writeText(result.description);
      setCopied(true);
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
      copyTimer.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setResult(null);
    setError("");
    setPhase("idle");
    setActiveStep(0);
    setCopied(false);
    setSampleLoaded(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const loadSample = () => {
    if (phase === "running") {
      return;
    }
    setForm(SAMPLE_FORM);
    setErrors({});
    setResult(null);
    setError("");
    setPhase("idle");
    setActiveStep(0);
    setCopied(false);
    setSampleLoaded(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToResult = () => {
    resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const feedbackLines = (result?.feedback ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);

  const hasPlaceholders = /\[[^\]]+\]/.test(result?.description ?? "");

  const statusLabel =
    phase === "idle"
      ? "Ready"
      : phase === "running"
        ? "Working"
        : phase === "done"
          ? "Done"
          : "Needs attention";

  const currentStage = AGENT_STEPS[activeStep];

  return (
    <main className="workspace shell">
      <section className="workspace-head">
        <button type="button" className="text-btn" onClick={onBack}>
          <ArrowLeft className="icon-sm" />
          Back to landing
        </button>
        <span className="eyebrow">
          <Sparkles className="icon-sm" />
          ImpactLine workspace
        </span>
        <h1>Turn your project into a resume entry.</h1>
        <p>
          Fill in the basics and one source. In about a minute you'll get a title,
          a one-line summary, and three result-first bullets you can paste under
          Projects.
        </p>
      </section>

      <ol className="flow-tracker" aria-label="Workspace progress">
        {FLOW_STEPS.map((step, index) => {
          const state = getFlowState(index, phase);
          return (
            <li
              key={step.title}
              className={`flow-step is-${state}`}
              aria-current={state === "current" ? "step" : undefined}
            >
              <span className="flow-num" aria-hidden="true">
                {state === "done" ? (
                  <Check />
                ) : state === "error" ? (
                  <AlertCircle />
                ) : (
                  index + 1
                )}
              </span>
              <div>
                <strong>{step.title}</strong>
                <span>{step.hint}</span>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="workspace-grid">
        <form className="panel form-panel" onSubmit={handleSubmit} noValidate>
          <div className="panel-heading">
            <div>
              <h2>Describe your project</h2>
              <p className="panel-sub">
                One source is enough. More detail gives you stronger bullets.
              </p>
            </div>
            <button
              type="button"
              className="text-btn example-btn"
              onClick={loadSample}
              disabled={phase === "running"}
            >
              <Sparkles className="icon-sm" />
              Try a sample
            </button>
          </div>

          {sampleLoaded ? (
            <p className="sample-note" role="status">
              <Check className="icon-xs" />
              Sample loaded. Edit anything you like, then generate.
            </p>
          ) : null}

          <div className="form-section">
            <span className="form-section-label">The basics</span>

            <div className={`field ${errors.projectName ? "has-error" : ""}`}>
              <label htmlFor="project-name">Project name</label>
              <input
                id="project-name"
                name="project-name"
                type="text"
                value={form.projectName}
                onChange={updateField("projectName")}
                placeholder="Match Predictor"
                autoComplete="off"
                required
                aria-invalid={Boolean(errors.projectName)}
                aria-describedby="project-name-helper"
              />
              <span id="project-name-helper" className="helper">
                What do you call it on your resume?
              </span>
              {errors.projectName ? (
                <span className="field-error">{errors.projectName}</span>
              ) : null}
            </div>

            <div className={`field ${errors.jobRole ? "has-error" : ""}`}>
              <label htmlFor="job-role">Role you're applying for</label>
              <input
                id="job-role"
                name="job-role"
                type="text"
                value={form.jobRole}
                onChange={updateField("jobRole")}
                placeholder="Machine Learning Engineer"
                autoComplete="off"
                required
                aria-invalid={Boolean(errors.jobRole)}
                aria-describedby="job-role-helper"
              />
              <span id="job-role-helper" className="helper">
                e.g. Machine Learning Engineer, Marketing Analyst
              </span>
              {errors.jobRole ? (
                <span className="field-error">{errors.jobRole}</span>
              ) : null}
            </div>
          </div>

          <div className="form-section">
            <span className="form-section-label">Where we should look</span>
            <p className="form-section-help">
              Pick at least one. Links give us the most to work with; notes work
              for private or non-code projects.
            </p>

            <div className="field-row">
              <div className="field">
                <label htmlFor="github-url">
                  <Github className="icon-xs" />
                  GitHub link <span className="optional">(optional)</span>
                </label>
                <input
                  id="github-url"
                  name="github-url"
                  type="url"
                  value={form.githubUrl}
                  onChange={updateField("githubUrl")}
                  placeholder="https://github.com/you/project"
                  autoComplete="off"
                  aria-describedby="github-helper"
                />
                <span id="github-helper" className="helper">
                  We'll read your README and code. Public repos only.
                </span>
              </div>

              <div className="field">
                <label htmlFor="website-url">
                  <Globe className="icon-xs" />
                  Website link <span className="optional">(optional)</span>
                </label>
                <input
                  id="website-url"
                  name="website-url"
                  type="url"
                  value={form.websiteUrl}
                  onChange={updateField("websiteUrl")}
                  placeholder="https://yourproject.com"
                  autoComplete="off"
                  aria-describedby="website-helper"
                />
                <span id="website-helper" className="helper">
                  A demo, docs, or landing page.
                </span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="notes">
                <FileText className="icon-xs" />
                Describe what you did{" "}
                <span className="optional">(notes)</span>
              </label>
              <textarea
                id="notes"
                name="notes"
                value={form.notes}
                onChange={updateField("notes")}
                placeholder="Built a match predictor with Python and FastAPI. Include any numbers: users, % improvement, time saved, revenue."
                maxLength={2000}
                aria-describedby="notes-helper"
              />
              <div className="field-helper-row">
                <span id="notes-helper" className="helper">
                  2-5 sentences. Include any numbers: users, % improvement, time
                  saved, revenue.
                </span>
                <span className="char-count">{form.notes.length}/2000</span>
              </div>
            </div>
          </div>

          {errors.sources ? (
            <div className="source-note has-error" role="alert">
              <AlertCircle className="icon-sm" />
              <span>{errors.sources}</span>
            </div>
          ) : null}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={phase === "running"}
          >
            {phase === "running" ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Working on your entry...
              </>
            ) : (
              <>
                <Sparkles className="icon-sm" />
                Generate my resume entry
                <ArrowRight className="icon-sm" />
              </>
            )}
          </button>
          <p className="form-footnote">
            No invented numbers. Anything missing is flagged for you.
          </p>
        </form>

        <section className="panel pipeline-panel" aria-label="Generation status">
          <div className="panel-heading">
            <div>
              <h2>What's happening</h2>
              <p className="panel-sub">
                This panel updates while we work on your entry.
              </p>
            </div>
            <span className={`status-pill status-${phase}`} aria-live="polite">
              {statusLabel}
            </span>
          </div>

          {phase === "idle" ? (
            <div className="progress-state">
              <div className="progress-state-head">
                <span className="progress-state-icon">
                  <Sparkles />
                </span>
                <div>
                  <strong>Nothing has run yet</strong>
                  <span>
                    When you click Generate, we'll work through these steps
                    automatically.
                  </span>
                </div>
              </div>
              <ul className="expect-list">
                <li>
                  <Search />
                  <span>
                    <strong>Read</strong> the sources you gave us.
                  </span>
                </li>
                <li>
                  <PenLine />
                  <span>
                    <strong>Write</strong> a title, summary, and three bullets.
                  </span>
                </li>
                <li>
                  <UserCheck />
                  <span>
                    <strong>Check</strong> the wording and flag missing numbers.
                  </span>
                </li>
              </ul>
              <p className="progress-time">
                <Clock />
                Usually under a minute. You don't need to do anything.
              </p>
            </div>
          ) : null}

          {phase === "running" ? (
            <div className="progress-state is-running" aria-live="polite">
              <div className="progress-state-head">
                <span className="progress-state-icon">
                  <span className="pipeline-spinner" aria-hidden="true" />
                </span>
                <div>
                  <strong>{currentStage?.label ?? "Finalizing"}</strong>
                  <span>
                    {currentStage?.hint ??
                      "Putting the finishing touches on your entry."}
                  </span>
                </div>
              </div>
              <div
                className="progress-bar"
                role="progressbar"
                aria-label="Generating your entry"
              >
                <span />
              </div>
              <p className="progress-time">
                <Clock />
                Usually under a minute. Keep this tab open.
              </p>
            </div>
          ) : null}

          {phase === "done" ? (
            <div className="progress-state is-done">
              <div className="progress-state-head">
                <span className="progress-state-icon">
                  <Check />
                </span>
                <div>
                  <strong>Your entry is ready</strong>
                  <span>
                    Review it below, replace any [brackets], then copy it into
                    your resume.
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm done-btn"
                onClick={scrollToResult}
              >
                View my entry
                <ArrowRight className="icon-sm" />
              </button>
            </div>
          ) : null}

          {error ? (
            <div className="error-box" role="alert">
              <AlertCircle className="icon-sm" />
              <div>
                <strong>Couldn't generate your entry</strong>
                <span>{error}</span>
                <span className="error-followup">
                  Your answers are still here. Adjust them and try again.
                </span>
              </div>
            </div>
          ) : null}

          <div className="pipeline-block">
            <div className="pipeline-block-head">
              <h3>Behind the scenes</h3>
              <span>
                {phase === "idle"
                  ? "6 steps queued"
                  : phase === "running"
                    ? "In progress"
                    : phase === "done"
                      ? "All complete"
                      : "Stopped"}
              </span>
            </div>
            <Pipeline phase={phase} activeStep={activeStep} />
          </div>

          <p className="pipeline-tip">
            We only use the sources you provide. Nothing is saved after your
            entry is generated.
          </p>
        </section>
      </div>

      {result ? (
        <section ref={resultRef} className="results">
          <div className="results-head">
            <div>
              <p className="section-kicker">Step 3 · Review &amp; copy</p>
              <h2>Your resume entry is ready</h2>
              <p className="results-sub">
                Paste this under the Projects section of your resume. Check
                these three things first:
              </p>
            </div>
            <button
              type="button"
              className={`btn ${copied ? "btn-copied" : "btn-secondary"}`}
              onClick={copyEntry}
            >
              {copied ? <Check className="icon-sm" /> : <Copy className="icon-sm" />}
              {copied ? "Copied" : "Copy entry"}
            </button>
          </div>

          <div className="next-steps" aria-label="Before you paste">
            <span>Before you paste</span>
            <ol>
              <li>
                <span className="next-num" aria-hidden="true">
                  1
                </span>
                Replace highlighted [brackets] with real numbers
              </li>
              <li>
                <span className="next-num" aria-hidden="true">
                  2
                </span>
                Copy the entry
              </li>
              <li>
                <span className="next-num" aria-hidden="true">
                  3
                </span>
                Paste it under Projects
              </li>
            </ol>
          </div>

          {hasPlaceholders ? (
            <div className="placeholder-note">
              <AlertCircle className="icon-sm" />
              <span>
                Highlighted items are missing numbers. Replace them with your
                real figures — don't guess.
              </span>
            </div>
          ) : (
            <div className="placeholder-note is-clear">
              <Check className="icon-sm" />
              <span>No missing numbers. This entry is ready to paste.</span>
            </div>
          )}

          <div className="result-grid">
            <article className="result-card">
              <div className="result-meta">
                <span className="preview-badge">Resume ready</span>
                <span>{result.project_name}</span>
                <span className="result-dot" aria-hidden="true" />
                <span>Result-first</span>
              </div>
              <ResumeEntry text={result.description} />
            </article>

            <aside className="feedback-card">
              <div className="feedback-head">
                <span className="feedback-icon" aria-hidden="true">
                  <UserCheck />
                </span>
                <div>
                  <h3>Before you apply</h3>
                  <p>
                    A short checklist from our recruiter review of what to verify
                    or add.
                  </p>
                </div>
              </div>
              {feedbackLines.length > 0 ? (
                <ul className="feedback-list">
                  {feedbackLines.map((line, index) => (
                    <li key={index}>
                      <Check className="icon-xs" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="feedback-empty">
                  No changes suggested. You're ready to apply.
                </p>
              )}
            </aside>
          </div>

          <div className="results-actions">
            <button type="button" className="btn btn-ghost" onClick={resetForm}>
              <Refresh className="icon-sm" />
              Start a new project
            </button>
            <button type="button" className="btn btn-primary" onClick={copyEntry}>
              {copied ? <Check className="icon-sm" /> : <Copy className="icon-sm" />}
              {copied ? "Copied to clipboard" : "Copy your entry"}
            </button>
          </div>
        </section>
      ) : null}
    </main>
  );
}
