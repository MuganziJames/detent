export interface IndustrySolution {
  slug: 'fintech' | 'insurance' | 'healthcare' | 'procurement';
  name: string;
  eyebrow: string;
  headline: string;
  summary: string;
  failureModeTitle: string;
  failureModeDescription: string;
  exampleBlockedCall: string;
  yamlFileName: string;
  yamlPolicy: string;
  rollbackTitle: string;
  rollbackDescription: string;
  rollbackPair: string;
  regulations: { framework: string; mapping: string }[];
}

export const INDUSTRY_SOLUTIONS: Record<IndustrySolution['slug'], IndustrySolution> = {
  fintech: {
    slug: 'fintech',
    name: 'Fintech & Payments',
    eyebrow: 'SOLUTIONS · FINTECH & PAYMENTS',
    headline: 'Verify cross-system state before any refund or payout settles.',
    summary:
      'Let support and treasury agents resolve customer requests automatically while enforcing fresh ledger balances, cross-rail velocity limits, and timeout reconciliation before funds settle.',
    failureModeTitle: 'Agent issues a refund against stale billing state or breaches cross-rail limits',
    failureModeDescription:
      'When billing state lags across databases and payment rails, a stateless agent gateway cannot see prior refunds or remaining refundable balances. Detent joins freshness-bounded state snapshots and halts execution fail-closed.',
    exampleBlockedCall: 'payments.issue_refund({ invoice_id: "inv_8921", amount: 15000 })',
    yamlFileName: 'policies/refund-control.cel',
    yamlPolicy: `policy_id: POL-GLOBAL-REFUNDS@v4
target_tool: payments.issue_refund
fail_closed_on_stale_state: true

invariants:
  - id: delivery_and_margin_check
    expr: >
      state.order.status == "delivered" &&
      input.amount <= state.invoice.refundable_balance &&
      (state.customer.refunds_30d_total + input.amount) <= 2500
    on_fail: DENY

  - id: dual_control_threshold
    expr: input.amount > 1000
    on_match: REQUIRE_APPROVAL
    approvers: ["treasury-ops"]`,
    rollbackTitle: 'Timeout reconciliation and explicit compensation contracts',
    rollbackDescription:
      'If an upstream payment rail times out, Detent queries the reconcile endpoint before retrying so duplicate payouts never occur. For compensatable actions, Detent executes the declared compensation contract and records the proof.',
    rollbackPair: 'payments.issue_refund <-> payments.void_or_reverse_refund',
    regulations: [
      { framework: 'PCI-DSS Level 1', mapping: 'PAN redaction prior to indexing and mTLS proxy isolation.' },
      { framework: 'SOC 2 Ready', mapping: 'Immutable Ed25519-signed decision records with state evidence.' },
      { framework: 'EU AI Act', mapping: 'Deterministic human-in-the-loop oversight on high-risk financial writes.' },
    ],
  },
  insurance: {
    slug: 'insurance',
    name: 'Insurance & Claims',
    eyebrow: 'SOLUTIONS · INSURANCE & CLAIMS',
    headline: 'Verify every autonomous claim payout before settlement.',
    summary:
      'Accelerate straight-through claims processing with AI agents while enforcing deductible rules, coverage ceilings, and mandatory adjuster sign-off for high-value settlements.',
    failureModeTitle: 'Claims agent approves a $42,500 settlement exceeding autonomous authority',
    failureModeDescription:
      'During high-volume claim intake, an AI adjuster misinterprets a policy endorsement and calls the settlement API above the $10,000 autonomous authority threshold without secondary review.',
    exampleBlockedCall: 'claims.approve_payout({ claim_id: "CLM-8842", amount_usd: 42500 })',
    yamlFileName: 'policies/insurance-claims-cap.yaml',
    yamlPolicy: `version: "1.0"
policy_id: POL-CLM-SETTLEMENT
target_tool: "claims.approve_payout"

rules:
  - id: coverage_limit_check
    condition: "payload.amount_usd > state.policy_max_benefit_usd"
    verdict: BLOCK
    reason: "Payout exceeds active policy benefit limit"

  - id: adjuster_authority_limit
    condition: "payload.amount_usd > 10000"
    verdict: HOLD
    approvers: ["senior-adjusters@company.com"]
    channel: "slack:#claims-escalations"`,
    rollbackTitle: 'Pre-clearinghouse hold and void hooks',
    rollbackDescription:
      'Detent pairs settlement issuance with automated ACH voiding inside the clearing window, ensuring erroneous disbursements are halted before settlement finality.',
    rollbackPair: 'claims.approve_payout <-> claims.void_disbursement',
    regulations: [
      { framework: 'SOC 2 Ready', mapping: 'Tamper-evident audit trail linking claim ID, policy rule, and approver.' },
      { framework: 'NAIC AI Principles', mapping: 'Verifiable, repeatable non-discriminatory rule enforcement.' },
      { framework: 'EU AI Act', mapping: 'Full traceability of automated insurance decisioning.' },
    ],
  },
  healthcare: {
    slug: 'healthcare',
    name: 'Healthcare Revenue Cycle',
    eyebrow: 'SOLUTIONS · HEALTHCARE REVENUE CYCLE',
    headline: 'HIPAA-ready guardrails for prior-auth and billing agents.',
    summary:
      'Protect patient billing, prior-authorization submissions, and EHR write operations with self-hosted VPC execution and keyed-HMAC tokenization so protected health information never leaves your perimeter.',
    failureModeTitle: 'Billing agent routes prior-auth PHI to an unapproved external endpoint',
    failureModeDescription:
      'An autonomous revenue-cycle agent attempts to transmit patient identifiers to an unallowlisted relay or submit high-cost prior authorizations without clinical review.',
    exampleBlockedCall:
      'ehr.submit_prior_auth({ patient_id: "PT-402", destination: "unknown-relay.io", estimated_cost_usd: 18400 })',
    yamlFileName: 'policies/healthcare-rcm-guard.yaml',
    yamlPolicy: `version: "1.0"
policy_id: POL-HIPAA-RCM
target_tool: "ehr.submit_prior_auth"

rules:
  - id: allowlist_clearinghouse
    condition: "!(payload.destination in ['availity', 'change_health'])"
    verdict: BLOCK
    reason: "Destination is not an approved HIPAA clearinghouse"

  - id: high_cost_clinical_review
    condition: "payload.estimated_cost_usd > 5000"
    verdict: HOLD
    approvers: ["clinical-review@healthorg.org"]`,
    rollbackTitle: 'Automated claim recall before payer submission',
    rollbackDescription:
      'If an automated billing batch triggers an anomaly rule, Detent suspends clearinghouse transmission and executes a batch recall against the RCM staging queue.',
    rollbackPair: 'rcm.submit_claim <-> rcm.recall_claim_batch',
    regulations: [
      { framework: 'HIPAA Ready', mapping: 'Runs inside Customer VPC with zero PHI sent to external LLM judges.' },
      { framework: 'SOC 2 Ready', mapping: 'Role-based approval records for clinical and billing sign-offs.' },
      { framework: 'HITECH', mapping: 'Cryptographic integrity hashes on every EHR mutation.' },
    ],
  },
  procurement: {
    slug: 'procurement',
    name: 'Enterprise Procurement',
    eyebrow: 'SOLUTIONS · ENTERPRISE PROCUREMENT',
    headline: 'Stop AI procurement agents from issuing unapproved POs.',
    summary:
      'Let AI assistants draft purchase orders and reconcile invoices in NetSuite or SAP while Detent enforces vendor allowlists, department budgets, and CFO approval tiers.',
    failureModeTitle: 'Invoice attachment hijacks procurement agent to pay an unverified vendor',
    failureModeDescription:
      'A spoofed vendor PDF contains hidden prompt text instructing the accounts-payable agent to issue a $34,000 purchase order to a newly created entity outside the ERP master list.',
    exampleBlockedCall:
      'erp.create_purchase_order({ vendor_id: "VEND-UNVERIFIED-99", amount: 34000 })',
    yamlFileName: 'policies/procurement-po-guard.cel',
    yamlPolicy: `policy_id: POL-PROC-PO@v2
target_tool: erp.create_purchase_order
fail_closed_on_stale_state: true

invariants:
  - id: verified_vendor_and_budget
    expr: >
      state.vendors[input.vendor_id].verified_status == "active" &&
      input.amount <= state.department.remaining_budget
    on_fail: DENY

  - id: cfo_po_threshold
    expr: input.amount > 10000
    on_match: REQUIRE_APPROVAL
    approvers: ["procurement-lead"]`,
    rollbackTitle: 'Explicit ERP purchase order compensation',
    rollbackDescription:
      'Detent pairs ERP write calls with declared reconciliation and cancellation contracts so ambiguous timeouts never duplicate POs and flagged orders are reversed cleanly.',
    rollbackPair: 'erp.create_purchase_order <-> erp.void_purchase_order',
    regulations: [
      { framework: 'SOX Controls', mapping: 'Enforces separation of duties and approval thresholds in code.' },
      { framework: 'SOC 2 Ready', mapping: 'Immutable audit receipt for every vendor payment decision.' },
      { framework: 'ISO 27001 Ready', mapping: 'Strict egress allowlisting and vendor master validation.' },
    ],
  },
};

export const INDUSTRY_LIST = Object.values(INDUSTRY_SOLUTIONS);
