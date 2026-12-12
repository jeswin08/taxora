import type { ReactNode } from "react";
import Link from "next/link";

type IconName = "building" | "layers" | "search" | "scale" | "users" | "arrow" | "check";

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    building: <><path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4" /><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01M16 13v.01M16 16v.01M16 19v.01" /></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /><path d="M8 11h6M11 8v6" /></>,
    scale: <><path d="M12 3v18M5 7h14M5 7l-3 6h6L5 7Zm14 0-3 6h6l-3-6ZM8 21h8" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    arrow: <><path d="M5 12h14M12 5l7 7-7 7" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

const features: { icon: IconName; title: string; description: string }[] = [
  { icon: "building", title: "Property portfolio", description: "Keep property details and assessment records organized in one clear workspace." },
  { icon: "layers", title: "Comparable analysis", description: "Review relevant property data alongside your assessment to add useful context." },
  { icon: "search", title: "Overvaluation screening", description: "Surface assessments that may warrant a closer look, with transparent supporting signals." },
  { icon: "scale", title: "Assessment benchmarking", description: "Put assessed values in context with available market and property information." },
  { icon: "users", title: "Workspaces for your role", description: "A focused experience for property owners and the consultants who support them." },
];

const steps = [
  ["01", "Create your account", "Set up a workspace for your property review."],
  ["02", "Add a property", "Enter its location, key details and current assessment."],
  ["03", "Analyze the assessment", "Explore available property comparisons and assessment context."],
  ["04", "Review your insights", "Use the findings to decide what questions to ask next."],
];

const faqs = [
  ["What is Taxora?", "Taxora helps property owners and consultants organize property information and review property tax assessments with relevant context."],
  ["Does Taxora guarantee a lower assessment or tax bill?", "No. Taxora provides analysis and decision-support tools; it does not guarantee an assessment change, appeal outcome or savings."],
  ["What information do I need to get started?", "You can start with a property's address, type, building area and current assessed value. Additional details can help create a more complete profile."],
  ["Who is Taxora for?", "Taxora is designed for property owners reviewing their own assessments and consultants supporting property assessment reviews."],
];

export function LandingPage() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <Link className="landing-brand" href="/" aria-label="Taxora home"><span className="landing-brand-mark">T</span>taxora</Link>
          <nav aria-label="Main navigation">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
          </nav>
          <div className="landing-nav-actions">
            <Link className="landing-signin" href="/login">Sign in</Link>
            <Link className="landing-button landing-button-small" href="/register">Get started <Icon name="arrow" /></Link>
          </div>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-hero-inner">
            <div className="landing-hero-copy">
              <span className="landing-eyebrow"><span /> Property tax clarity, in one place</span>
              <h1>A clearer view of your property assessment.</h1>
              <p>Bring your property details, assessment information and comparable insights together to make your next steps feel more informed.</p>
              <div className="landing-hero-actions">
                <Link className="landing-button" href="/register">Get started <Icon name="arrow" /></Link>
                <a className="landing-text-link" href="#how-it-works">See how it works <span aria-hidden="true">↓</span></a>
              </div>
              <div className="landing-note"><Icon name="check" /> Clear insights. Your decisions.</div>
            </div>

            <div className="preview-wrap" aria-label="Illustration of the Taxora assessment dashboard">
              <div className="preview-glow" />
              <div className="preview-window">
                <div className="preview-topbar"><div className="preview-brand"><span className="landing-brand-mark">T</span> taxora</div><div className="preview-avatar">JD</div></div>
                <div className="preview-body">
                  <div className="preview-sidebar"><i /><i /><i /><i /></div>
                  <div className="preview-content">
                    <div className="preview-heading"><div><span className="preview-kicker">PROPERTY OVERVIEW</span><strong>Assessment review</strong></div><span className="preview-tag">In review</span></div>
                    <div className="preview-property"><div className="preview-house"><Icon name="building" /></div><div><strong>Property profile</strong><span>Details and assessment information</span></div><span className="preview-chevron">↗</span></div>
                    <div className="preview-grid">
                      <div className="preview-card"><span>ASSESSMENT CONTEXT</span><div className="preview-chart"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><b /></div><div className="preview-chart-labels"><span>Property details</span><span>Comparable context</span></div></div>
                      <div className="preview-card preview-insights"><span>REVIEW SIGNALS</span><div className="preview-signal"><i /> Property profile</div><div className="preview-signal"><i /> Assessment details</div><div className="preview-signal"><i /> Comparable data</div></div>
                    </div>
                    <div className="preview-footer"><span><i /> Review workspace</span><span>Explore insights <b>→</b></span></div>
                  </div>
                </div>
              </div>
              <div className="preview-float"><span><Icon name="layers" /></span><div><strong>Everything in context</strong><small>Property · Assessment · Insights</small></div></div>
            </div>
          </div>
          <div className="landing-hero-bottom"><span>Built for a more informed property review</span><span>Property owners <i /> Consultants <i /> Clearer decisions</span></div>
        </section>

        <section className="landing-section features-section" id="features">
          <div className="landing-section-heading">
            <span className="landing-eyebrow">A better way to review</span>
            <h2>Make sense of the details<br />behind your assessment.</h2>
            <p>Practical tools to help you organize property information and explore what your assessment is telling you.</p>
          </div>
          <div className="feature-grid">
            {features.map(feature => <article className="feature-card" key={feature.title}><span className="feature-icon"><Icon name={feature.icon} /></span><h3>{feature.title}</h3><p>{feature.description}</p></article>)}
          </div>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="landing-section how-inner">
            <div className="how-copy"><span className="landing-eyebrow">A straightforward process</span><h2>From property details to a clearer picture.</h2><p>Keep the process simple: start with what you know, then explore the context that helps you review your assessment.</p><Link className="landing-button" href="/register">Start your review <Icon name="arrow" /></Link></div>
            <div className="steps-list">{steps.map(([number, title, description]) => <article className="step" key={number}><span className="step-number">{number}</span><div><h3>{title}</h3><p>{description}</p></div></article>)}</div>
          </div>
        </section>

        <section className="landing-section audience-section">
          <div className="landing-section-heading">
            <span className="landing-eyebrow">Made for your perspective</span>
            <h2>One platform. Different points of view.</h2>
          </div>
          <div className="audience-grid">
            <article className="audience-card"><span className="audience-icon"><Icon name="building" /></span><div><span className="audience-label">For property owners</span><h3>Understand the property you own.</h3><p>Bring your assessment details together, explore relevant context and feel prepared to decide what to do next.</p><Link href="/register">Create an owner account <Icon name="arrow" /></Link></div></article>
            <article className="audience-card audience-consultant"><span className="audience-icon"><Icon name="users" /></span><div><span className="audience-label">For consultants</span><h3>Support reviews with more context.</h3><p>Organize property information and assessment insights in a dedicated workspace for your review process.</p><Link href="/register">Create a consultant account <Icon name="arrow" /></Link></div></article>
          </div>
        </section>

        <section className="benefit-section">
          <div className="landing-section benefit-inner"><div><span className="landing-eyebrow">Clarity over complexity</span><h2>Good decisions start with a better-informed view.</h2></div><ul><li><Icon name="check" /> Property details and assessment information, together</li><li><Icon name="check" /> Comparable context to support a closer review</li><li><Icon name="check" /> Transparent insights, without promises or pressure</li></ul></div>
        </section>

        <section className="landing-section faq-section" id="faq">
          <div className="landing-section-heading"><span className="landing-eyebrow">Frequently asked questions</span><h2>Good to know before you start.</h2></div>
          <div className="faq-list">{faqs.map(([question, answer]) => <details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div>
        </section>

        <section className="final-cta">
          <div className="final-cta-inner"><span className="landing-eyebrow">Your property review, made clearer</span><h2>Start with the details.<br />See the bigger picture.</h2><p>Create your workspace and take a closer look at your property assessment.</p><Link className="landing-button landing-button-light" href="/register">Get started <Icon name="arrow" /></Link></div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner"><Link className="landing-brand" href="/"><span className="landing-brand-mark">T</span>taxora</Link><span>Property assessment insights, made clearer.</span><nav aria-label="Footer navigation"><a href="#features">Features</a><a href="#faq">FAQ</a><Link href="/login">Sign in</Link></nav><small>© {new Date().getFullYear()} Taxora</small></div>
      </footer>
    </div>
  );
}
