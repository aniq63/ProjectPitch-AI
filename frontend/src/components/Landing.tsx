import { useEffect, useRef } from "react";
import type { ComponentType, SVGProps } from "react";

import {
  ArrowRight,
  Check,
  ChevronDown,
  Code,
  Copy,
  FileText,
  Github,
  Globe,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
  Users,
} from "./icons";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

interface Feature {
  title: string;
  text: string;
  Icon: Icon;
}

const features: Feature[] = [
  {
    title: "Result-first bullets",
    text: "Every bullet leads with the outcome, then how you achieved it.",
    Icon: Target,
  },
  {
    title: "ATS-friendly",
    text: "Plain text and role-relevant keywords that applicant tracking systems can read.",
    Icon: ShieldCheck,
  },
  {
    title: "For every career",
    text: "Works for developers, analysts, marketers, designers, and more.",
    Icon: Users,
  },
  {
    title: "Reads your code",
    text: "Connect a GitHub repo and we pull out the stack, features, and real metrics.",
    Icon: Code,
  },
  {
    title: "No invented numbers",
    text: "We only use facts from your project. Missing numbers are flagged so you can add real ones.",
    Icon: Check,
  },
  {
    title: "Recruiter review",
    text: "A final check tightens every bullet the way a senior recruiter would.",
    Icon: UserCheck,
  },
];

const steps: { title: string; text: string; Icon: Icon }[] = [
  {
    title: "Tell us about your project.",
    text: "Add a GitHub link, a website link, or just a few sentences describing what you did.",
    Icon: FileText,
  },
  {
    title: "Choose your target role.",
    text: "We tailor the keywords and wording to the job you're applying for.",
    Icon: Target,
  },
  {
    title: "Copy your entry.",
    text: "Get a polished title, summary, and three bullets ready to paste into your resume.",
    Icon: Copy,
  },
];

const faqs: { question: string; answer: string }[] = [
  {
    question: "Will you make up numbers?",
    answer:
      "No. We only use facts found in your project. If a result needs a number we can't find, we leave a placeholder for you to fill in.",
  },
  {
    question: "Do I need to be a developer?",
    answer:
      "No. If you don't have a GitHub or website, describe your project in a few sentences and we'll handle the rest.",
  },
  {
    question: "Is my code stored?",
    answer:
      "No. Your repository and website content are processed in memory only to generate your entry. Nothing is saved to a database.",
  },
  {
    question: "What if my repo is private?",
    answer:
      "Right now we read public repos only. Use the notes box for private projects.",
  },
];

interface LandingProps {
  onOpenWorkspace: () => void;
}

export function Landing({ onOpenWorkspace }: LandingProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }

    const items = Array.from(root.querySelectorAll<HTMLElement>(".reveal"));

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      items.forEach((item) => item.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px" },
    );

    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef}>
      <main className="landing">
        <section className="hero shell">
          <div className="hero-copy">
            <span className="eyebrow reveal">
              <Sparkles className="icon-sm" />
              AI resume project writer
              <span className="eyebrow-dot" aria-hidden="true" />
            </span>
            <h1 className="reveal delay-1">
              Lead with the <span className="text-gradient">result.</span>
              <br />
              Land the interview.
            </h1>
            <p className="hero-sub reveal delay-2">
              Turn your GitHub repo, website, or project notes into a
              resume-ready project entry — title, stack line, summary, and 3
              ATS-friendly bullets tailored to the job you're applying for.
            </p>
            <div className="hero-actions reveal delay-3">
              <button className="btn btn-primary btn-lg" onClick={onOpenWorkspace}>
                Write my project description
                <ArrowRight className="icon-sm" />
              </button>
              <a className="btn btn-ghost btn-lg" href="#how-it-works">
                See how it works
              </a>
            </div>
            <p className="hero-fineprint reveal delay-3">
              No signup. One source is enough. Takes about a minute.
            </p>
            <div className="source-pills reveal delay-4" aria-label="Supported sources">
              <span>
                <Github className="icon-sm" /> GitHub repos
              </span>
              <span>
                <Globe className="icon-sm" /> Websites
              </span>
              <span>
                <FileText className="icon-sm" /> Plain notes
              </span>
            </div>
            <dl className="hero-stats reveal delay-4">
              <div>
                <dt>3</dt>
                <dd>result-first bullets</dd>
              </div>
              <div>
                <dt>6</dt>
                <dd>checks per entry</dd>
              </div>
              <div>
                <dt>0</dt>
                <dd>invented numbers</dd>
              </div>
            </dl>
          </div>

          <div className="hero-visual reveal delay-2">
            <div className="preview-card">
              <div className="preview-top">
                <span className="preview-dot" aria-hidden="true" />
                <span>sample output</span>
                <span className="preview-badge">ATS ready</span>
              </div>
              <div className="preview-entry">
                <p className="preview-title">
                  Match Predictor <span>| FastAPI, Scikit-learn, Docker</span>
                </p>
                <p className="preview-sub">
                  Web platform that predicts Premier League match outcomes for
                  football fans.
                </p>
                <ul className="preview-bullets">
                  <li>
                    <span className="bullet-pill">Result</span>
                    <span>
                      Reached <span className="token">[X]%</span> accuracy on unseen
                      matches by tuning an AdaBoost model with time-series
                      cross-validation.
                    </span>
                  </li>
                  <li>
                    <span className="bullet-pill">Action</span>
                    <span>
                      Served predictions through a FastAPI endpoint with cached model
                      inference.
                    </span>
                  </li>
                  <li>
                    <span className="bullet-pill">Rigor</span>
                    <span>Shipped reproducibly with Docker and automated tests.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="what-it-does" className="section shell">
          <div className="about-grid">
            <div>
              <p className="section-kicker reveal">What it does</p>
              <h2 className="reveal delay-1">
                Your project, explained the way recruiters read.
              </h2>
            </div>
            <p className="lead reveal delay-2">
              Most people know what they built but struggle to explain why it
              matters. <strong>ImpactLine</strong> reads your project and writes a
              recruiter-ready entry: a one-line summary of what it is, followed by
              three bullets that each start with the{" "}
              <span className="highlight">result</span> and then show the{" "}
              <span className="highlight">action</span> you took. No fluff, no
              made-up numbers.
            </p>
          </div>
        </section>

        <section id="how-it-works" className="section shell">
          <div className="section-head">
            <p className="section-kicker reveal">How it works</p>
            <h2 className="reveal delay-1">Three steps to a stronger project entry.</h2>
          </div>
          <div className="steps">
            {steps.map((step, index) => {
              const Icon = step.Icon;
              return (
                <article
                  key={step.title}
                  className={`step-card reveal delay-${index + 1}`}
                >
                  <span className="step-number">0{index + 1}</span>
                  <span className="step-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section id="why-result-first" className="section shell">
          <div className="why-grid">
            <div>
              <p className="section-kicker reveal">Why result-first?</p>
              <p className="why-quote reveal delay-1">
                Recruiters spend seconds on each project. Bullets that open with the
                outcome (
                <span className="quote-example">
                  "Cut report time from 6 hours to 30 minutes by..."
                </span>
                ) get noticed faster than ones that open with the tools you used.
                Every bullet we write leads with the result, then the action behind
                it.
              </p>
            </div>
            <aside className="why-stat-card reveal delay-2">
              <span className="why-stat">6s</span>
              <span className="why-stat-label">
                average time a recruiter spends on your project
              </span>
              <div className="why-meter" aria-hidden="true">
                <span />
              </div>
              <p>Lead with the outcome. Keep the tool list for the stack line.</p>
            </aside>
          </div>
        </section>

        <section id="features" className="section shell">
          <div className="section-head">
            <p className="section-kicker reveal">Features</p>
            <h2 className="reveal delay-1">Built for the six-second scan.</h2>
            <p className="reveal delay-2">
              Everything is tuned for one job: making your project legible,
              credible, and easy to shortlist.
            </p>
          </div>
          <div className="feature-grid">
            {features.map((feature, index) => {
              const Icon = feature.Icon;
              return (
                <article
                  key={feature.title}
                  className={`feature-card reveal delay-${(index % 3) + 1}`}
                >
                  <span className="feature-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section id="example" className="section shell">
          <div className="section-head">
            <p className="section-kicker reveal">Before / after</p>
            <h2 className="reveal delay-1">Same project. Stronger first line.</h2>
            <p className="reveal delay-2">
              The difference is not more detail. It is leading with what changed.
            </p>
          </div>
          <div className="compare-grid">
            <article className="compare-card before reveal">
              <span className="compare-tag">Before</span>
              <p>
                Made a website that predicts football matches using machine learning
                and Python.
              </p>
            </article>
            <article className="compare-card after reveal delay-1">
              <span className="compare-tag">After</span>
              <p className="compare-title">
                <strong>Match Predictor</strong>{" "}
                <span>| FastAPI, Scikit-learn, Docker</span>
              </p>
              <p className="compare-sub">
                Web platform that predicts Premier League match outcomes for football
                fans.
              </p>
              <p className="compare-bullet">
                <span className="bullet-pill">Result</span>
                Reached [X]% accuracy on unseen matches by tuning an AdaBoost model
                with time-series cross-validation.
              </p>
              <p className="compare-note">
                Anything in [brackets] is a number we couldn't find. Replace it with
                your real figure.
              </p>
            </article>
          </div>
        </section>

        <section id="faq" className="section shell">
          <div className="section-head">
            <p className="section-kicker reveal">FAQ</p>
            <h2 className="reveal delay-1">Questions, answered plainly.</h2>
          </div>
          <div className="faq-list">
            {faqs.map((faq, index) => (
              <details
                key={faq.question}
                className={`faq-item reveal delay-${(index % 3) + 1}`}
              >
                <summary>
                  <span>{faq.question}</span>
                  <ChevronDown className="faq-chevron" />
                </summary>
                <p className="faq-answer">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="shell">
          <div className="cta-band reveal">
            <span className="eyebrow">
              <Sparkles className="icon-sm" />
              Ready when you are
            </span>
            <h2>Lead with the result. Land the interview.</h2>
            <p>
              Bring a repo, a link, or a few sentences. Leave with a resume entry you
              can paste.
            </p>
            <button className="btn btn-primary btn-lg" onClick={onOpenWorkspace}>
              Write my project description
              <ArrowRight className="icon-sm" />
            </button>
          </div>
        </section>
      </main>

      <footer className="site-footer shell">
        <div className="footer-brand">
          <span className="brand-mark">IL</span>
          <span>ImpactLine</span>
        </div>
        <p>Built to help you say what you did, and why it mattered.</p>
      </footer>
    </div>
  );
}
