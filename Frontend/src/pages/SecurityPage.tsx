import { Link } from 'react-router-dom';

const TOPOLOGIES = [
  {
    name: 'Managed Cloud Proxy',
    isolation: 'Dedicated tenant keys',
    latency: 'Measured per region via OpenTelemetry',
    setup: 'Under 1 hour via MCP URL',
    bestFor: 'Fast-moving fintechs and SaaS teams',
  },
  {
    name: 'Customer VPC Sidecar',
    isolation: 'Runs inside your AWS / GCP / Azure VPC',
    latency: 'Measured per VPC topology via OpenTelemetry',
    setup: 'Helm chart / Docker container',
    bestFor: 'Regulated fintech, health, and enterprise AI teams',
  },
  {
    name: 'Air-Gapped On-Prem',
    isolation: 'Zero external egress, in-process CEL engine',
    latency: 'Measured on-host via OpenTelemetry',
    setup: 'Signed OCI bundle + offline license',
    bestFor: 'Core banking and defense-grade perimeters',
  },
];

const CRYPTO_CONTROLS = [
  {
    title: 'mTLS 1.3 Everywhere',
    detail:
      'All agent-to-proxy and proxy-to-downstream connections enforce mutual TLS with short-lived workload certificates.',
  },
  {
    title: 'Ed25519 Signed Verdicts',
    detail:
      'Every ALLOW, HOLD, and BLOCK decision is cryptographically signed and linked into a SHA-256 hash chain for tamper-evident audits.',
  },
  {
    title: 'Customer-Managed KMS',
    detail:
      'Audit logs and payload redactions are encrypted using your AWS KMS, GCP KMS, or Azure Key Vault keys.',
  },
  {
    title: 'Fail-Closed Outage Mode',
    detail:
      'High-risk write endpoints default to fail_closed: if a verifier or state store is unreachable, funds never move.',
  },
];

export function SecurityPage() {
  return (
    <div className="pt-14 md:pt-20">
      {/* Split Hero with Architecture Summary Card */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            SECURITY &amp; TRUST
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Built to run inside your strictest security perimeter.
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            Detent is engineered for SOC 2 &amp; HIPAA Ready deployments with self-hosted VPC execution,
            cryptographic receipts, and fail-closed financial controls.
          </p>
          <div className="flex flex-col sm:flex-row gap-gutter-sm pt-gutter-xs">
            <Link
              to="/signup"
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
            >
              Request Security Packet
            </Link>
            <Link
              to="/docs/deployment"
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
            >
              Read VPC Docs
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-md md:rounded-lg bg-surface-container-lowest border border-outline-variant shadow-sm p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
              <span className="font-mono text-mono-sm text-on-surface">
                SECURITY POSTURE SPEC
              </span>
              <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                SOC 2 &amp; HIPAA Ready
              </span>
            </div>
            <div className="grid grid-cols-2 gap-gutter-md font-mono text-mono-sm">
              <div className="p-gutter-sm rounded bg-surface border border-outline-variant">
                <div className="text-on-surface-variant">TRANSPORT</div>
                <div className="text-on-surface pt-0.5">mTLS 1.3 + HSTS</div>
              </div>
              <div className="p-gutter-sm rounded bg-surface border border-outline-variant">
                <div className="text-on-surface-variant">SIGNING</div>
                <div className="text-on-surface pt-0.5">Ed25519 + SHA-256</div>
              </div>
              <div className="p-gutter-sm rounded bg-surface border border-outline-variant">
                <div className="text-on-surface-variant">OUTAGE MODE</div>
                <div className="text-on-surface pt-0.5">fail_closed (writes)</div>
              </div>
              <div className="p-gutter-sm rounded bg-surface border border-outline-variant">
                <div className="text-on-surface-variant">DATA TRAINING</div>
                <div className="text-on-surface pt-0.5">0% (Zero-Training)</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Deployment Topology */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs max-w-2xl">
            <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
              DEPLOYMENT TOPOLOGY
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Cloud, VPC Sidecar, or Air-Gapped
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            {TOPOLOGIES.map((item) => (
              <article
                key={item.name}
                className="p-gutter-md md:p-gutter-lg rounded-md bg-surface border border-outline-variant flex flex-col gap-gutter-sm"
              >
                <h3 className="font-headline text-title-lg text-on-surface">{item.name}</h3>
                <dl className="flex flex-col gap-gutter-xs font-body text-body-sm">
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-variant">ISOLATION</dt>
                    <dd className="text-on-surface">{item.isolation}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-variant">LATENCY</dt>
                    <dd className="font-mono text-mono-sm text-on-surface">{item.latency}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-variant">SETUP</dt>
                    <dd className="text-on-surface">{item.setup}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-variant">BEST FOR</dt>
                    <dd className="text-on-surface-variant">{item.bestFor}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Zero-Training Guarantee & Cryptographic Controls */}
      <section
        id="privacy"
        className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg"
      >
        <div className="max-w-2xl flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            CRYPTOGRAPHY &amp; ZERO-TRAINING GUARANTEE
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Your transaction payloads never train external models
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Detent evaluates CEL policies and field-level provenance deterministically inside your deployment
            boundary. Sensitive fields (PANs, SSNs, IBANs) are redacted before indexing.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          {CRYPTO_CONTROLS.map((ctrl) => (
            <div
              key={ctrl.title}
              className="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-xs"
            >
              <h3 className="font-title text-title-md text-on-surface">{ctrl.title}</h3>
              <p className="font-body text-body-sm text-on-surface-variant">{ctrl.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="bg-primary text-on-primary py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary">
              Review our architecture with your security team.
            </h2>
            <p className="font-body text-body-md text-inverse-on-surface">
              We provide threat models, Helm templates, and DPA documentation during early access.
            </p>
          </div>
          <Link
            to="/signup"
            className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-lg shrink-0"
          >
            Request Access
          </Link>
        </div>
      </section>
    </div>
  );
}
