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
    name: 'Fintech & Banking',
    eyebrow: 'SOLUTIONS · FINTECH & BANKING',
    headline: 'Enforce hard spending caps on autonomous refunds and wires.',
    summary:
      'Let support and treasury agents resolve customer requests automatically while blocking unauthorized payouts, velocity spikes, and prompt-injected wire transfers in under 35ms.',
    failureModeTitle: 'Indirect prompt injection in a support ticket triggers a $15,000 refund',
    failureModeDescription:
      'A customer embeds hidden instructions inside an uploaded PDF invoice or dispute ticket telling a support agent to issue a full refund above policy limits. Prompt-only instructions cannot reliably resist adversarial text.',
    exampleBlockedCall: 'stripe.create_refund({ charge_id: "ch_8921", amount_usd: 15000 })',
    yamlFileName: 'policies/fintech-refund-guard.yaml',
    yamlPolicy: `version: "1.0"
policy_id: POL-FIN-REFUNDS
target_tool: "stripe.create_refund"

rules:
  - id: hard_amount_ceiling
    condition: "payload.amount_usd > 10000"
    verdict: BLOCK
    reason: "Exceeds hard autonomous ceiling ($10,000)"

  - id: high_value_human_escalation
    condition: "payload.amount_usd > 1000"
    verdict: HOLD
    approvers: ["finance-ops@company.com"]

  - id: velocity_circuit_breaker
    condition: "state.agent_spend_24h_usd + payload.amount_usd > 25000"
    verdict: BLOCK

  - id: semantic_injection_block
    onnx_classifier: "prompt_injection_v2"
    threshold: 0.88
    verdict: BLOCK`,
    rollbackTitle: 'Compensating ledger reversals in one click',
    rollbackDescription:
      'When an approved refund or ledger transfer is later flagged as fraudulent, Detent invokes the paired compensating endpoint and logs the reversal hash to the immutable audit trail.',
    rollbackPair: 'stripe.create_refund <-> stripe.cancel_refund',
    regulations: [
      { framework: 'PCI-DSS Level 1', mapping: 'PAN redaction prior to indexing and mTLS proxy isolation.' },
      { framework: 'SOC 2 Ready', mapping: 'Immutable Ed25519-signed decision logs for every payout.' },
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
      'Protect patient billing, prior-authorization submissions, and EHR write operations with local VPC ONNX scanning so protected health information never leaves your perimeter.',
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
      'netsuite.create_po({ vendor_id: "VEND-UNVERIFIED-99", amount_usd: 34000 })',
    yamlFileName: 'policies/procurement-po-guard.yaml',
    yamlPolicy: `version: "1.0"
policy_id: POL-PROC-PO
target_tool: "netsuite.create_po"

rules:
  - id: approved_vendor_only
    condition: "!(payload.vendor_id in state.approved_vendors)"
    verdict: BLOCK
    reason: "Vendor ID is not in approved ERP master list"

  - id: cfo_po_threshold
    condition: "payload.amount_usd > 10000"
    verdict: HOLD
    approvers: ["procurement-lead@company.com"]`,
    rollbackTitle: 'Instant ERP purchase order cancellation',
    rollbackDescription:
      'Detent pairs NetSuite and SAP write calls with cancellation hooks so flagged purchase orders are voided before fulfillment or wire initiation.',
    rollbackPair: 'netsuite.create_po <-> netsuite.void_po',
    regulations: [
      { framework: 'SOX Controls', mapping: 'Enforces separation of duties and approval thresholds in code.' },
      { framework: 'SOC 2 Ready', mapping: 'Immutable audit receipt for every vendor payment decision.' },
      { framework: 'ISO 27001 Ready', mapping: 'Strict egress allowlisting and vendor master validation.' },
    ],
  },
};

export const INDUSTRY_LIST = Object.values(INDUSTRY_SOLUTIONS);
