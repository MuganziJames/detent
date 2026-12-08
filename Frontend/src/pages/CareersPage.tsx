import { useState } from 'react';

const PRINCIPLES = [
  {
    title: 'Deterministic Rigor',
    description: 'We test edge cases obsessively on live financial rails.',
  },
  {
    title: 'Plain-English Clarity',
    description: 'Hard systems problems turned into calm, clear interfaces.',
  },
  {
    title: 'High Ownership',
    description: 'Everyone ships to production and talks to customers.',
  },
];

const OPEN_ROLES = [
  {
    id: 'staff-distributed-systems',
    department: 'ENGINEERING',
    title: 'Staff Distributed Systems Engineer',
    location: 'San Francisco • Full-time',
  },
  {
    id: 'senior-gateway-infra',
    department: 'ENGINEERING',
    title: 'Senior Gateway Infrastructure Engineer',
    location: 'New York or San Francisco • Full-time',
  },
  {
    id: 'ai-security-researcher',
    department: 'SECURITY RESEARCH',
    title: 'AI Security Researcher',
    location: 'New York • Full-time',
  },
  {
    id: 'senior-product-designer',
    department: 'PRODUCT & DESIGN',
    title: 'Senior Product Designer',
    location: 'San Francisco • Full-time',
  },
  {
    id: 'solutions-architect-finserv',
    department: 'GO-TO-MARKET',
    title: 'Solutions Architect  Financial Services',
    location: 'New York • Full-time',
  },
];

const HIRING_STEPS = [
  {
    step: '01',
    title: '30-Min Intro',
    description: 'Direct conversation with a hiring lead.',
  },
  {
    step: '02',
    title: 'Practical Session',
    description: 'Real-world architecture or design problem.',
  },
  {
    step: '03',
    title: 'Team Loop',
    description: 'Meet founders and teammates in SF or NYC.',
  },
  {
    step: '04',
    title: '48-Hour Offer',
    description: 'Clear feedback within two business days.',
  },
];

export function CareersPage() {
  const [appliedRoleId, setAppliedRoleId] = useState<string | null>(null);

  return (
    <div className="pt-14 md:pt-20">
      {/* Studio Split Hero */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            CAREERS AT DETENT
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Build the trust layer for autonomous finance.
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant max-w-prose text-pretty">
            A senior team of distributed systems engineers, AI security researchers, and designers
            in San Francisco and New York.
          </p>
          <div className="pt-gutter-xs md:pt-gutter-sm">
            <a
              href="#open-roles"
              className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
            >
              See Open Roles
            </a>
          </div>
        </div>

        <div className="lg:col-span-6">
          <img
            src="/images/careers_studio.jpg"
            alt="Sunlit San Francisco design and engineering studio"
            className="w-full h-48 sm:h-72 lg:h-96 object-cover rounded-md md:rounded-lg border border-outline-variant shadow-sm md:shadow-md"
          />
        </div>
      </section>

      {/* Culture & NYC Hub Visual Split + Open Principles */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
          <div className="lg:col-span-5">
            <img
              src="/images/team_collaboration.jpg"
              alt="Modern glass conference room in New York overlooking the skyline"
              className="w-full h-44 sm:h-64 lg:h-80 object-cover rounded-md md:rounded-lg border border-outline-variant"
            />
          </div>

          <div className="lg:col-span-7 flex flex-col gap-gutter-md md:gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                HOW WE WORK
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Small teams, direct impact
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md md:gap-gutter-lg">
              {PRINCIPLES.map((principle) => (
                <div
                  key={principle.title}
                  className="border-t border-outline-variant pt-gutter-sm md:pt-gutter-md flex flex-col gap-gutter-xs"
                >
                  <h3 className="font-title text-title-md text-on-surface">{principle.title}</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {principle.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Open Roles */}
      <section
        id="open-roles"
        className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg md:gap-gutter-xl"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
              OPEN POSITIONS
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Join our team
            </h2>
          </div>
          <span className="font-body text-body-sm md:text-body-md text-on-surface-variant">
            Top-decile equity • 100% health • SF &amp; NYC studios
          </span>
        </div>

        <div className="divide-y divide-outline-variant border-y border-outline-variant">
          {OPEN_ROLES.map((role) => {
            const isApplied = appliedRoleId === role.id;
            return (
              <article
                key={role.id}
                className="py-gutter-md md:py-gutter-lg flex items-center justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {role.department}
                  </span>
                  <h3 className="font-title text-title-md md:text-title-lg text-on-surface">
                    {role.title}
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {role.location}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAppliedRoleId(isApplied ? null : role.id)}
                  className={`shrink-0 px-gutter-md md:px-gutter-lg py-gutter-xs md:py-gutter-sm rounded font-label text-label-md transition-colors duration-state-change cursor-pointer ${isApplied
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-primary text-on-primary hover:bg-primary-container'
                    }`}
                >
                  {isApplied ? 'Interest Noted' : 'Apply'}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Hiring Process */}
      <section className="bg-surface-container-lowest border-t border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg md:gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
              HIRING PROCESS
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Fast, transparent, and respectful of your time
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md md:gap-gutter-xl">
            {HIRING_STEPS.map((item) => (
              <div
                key={item.step}
                className="border-t border-outline-variant pt-gutter-sm md:pt-gutter-md flex flex-col gap-gutter-xs"
              >
                <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                  {item.step}
                </span>
                <h3 className="font-title text-title-md text-on-surface">{item.title}</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
