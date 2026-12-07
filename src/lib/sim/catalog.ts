import {
  BUSINESS_TYPE_IDS,
  type BusinessTypeDefinition,
  type BusinessTypeId,
} from './types';

export const BUSINESS_CATALOG: Record<BusinessTypeId, BusinessTypeDefinition> = {
  software: {
    id: 'software',
    name: 'Software Company',
    tagline: 'Ship cloud products, close enterprise SaaS contracts, and scale recurring revenue.',
    baseTickIncome: 65,
    volatilityBias: 1.15,
    themeColors: {
      primary: '#38bdf8',
      accent: '#818cf8',
      floor: '#0f172a',
      sky: '#020617',
    },
    threeDStyle: 'saas_studio',
    upgradeTracks: {
      talent: {
        label: 'Principal Engineers',
        description: 'Hire full-stack architects to boost recurring SaaS output (+35% base tick/tier).',
      },
      infrastructure: {
        label: 'Cloud & Server Racks',
        description: 'Expand compute clusters and studio workstations (+45% base tick/tier & 3D expansion).',
      },
      marketing: {
        label: 'Developer Relations',
        description: 'Grow inbound pipeline (+8 reputation now & +20% email reward/tier).',
      },
      automation: {
        label: 'CI/CD & AI Copilot',
        description: 'Automate deployments and triage (+25% tick yield/tier & orbital AI drones).',
      },
    },
    starterEmails: [
      {
        sender: 'deals@horizon-retail.example',
        subject: 'Pilot SaaS Contract — 120 Seats',
        body: 'Horizon Retail wants to pilot your workflow platform this quarter. We can sign an upfront starter sprint or offer a deeper integration retainer.',
        category: 'client',
        actionOptions: [
          {
            id: 'accept_sprint',
            label: 'Close Fast Pilot (+$320)',
            cashDelta: 320,
            reputationDelta: 4,
            summary: 'Delivered the 120-seat pilot ahead of schedule.',
          },
          {
            id: 'custom_onboarding',
            label: 'Invest in Custom Onboarding (-$150, +10 Rep)',
            cashDelta: -150,
            reputationDelta: 10,
            summary: 'Built bespoke SSO onboarding that wowed enterprise buyers.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'ops@cloudcompute.example',
        subject: 'Latency Spike Alert on EU-West Node',
        body: 'Traffic surged 3x overnight. We can spin up reserved capacity immediately or throttle non-paying free-tier workspaces.',
        category: 'crisis',
        actionOptions: [
          {
            id: 'provision_nodes',
            label: 'Provision Reserved Nodes (-$180, +6 Rep)',
            cashDelta: -180,
            reputationDelta: 6,
            summary: 'Scaled cluster cleanly with zero customer downtime.',
            requiresFunds: true,
          },
          {
            id: 'throttle_free',
            label: 'Throttle Free Tier (+$40, -5 Rep)',
            cashDelta: 40,
            reputationDelta: -5,
            summary: 'Saved server spend by rate-limiting free accounts.',
          },
        ],
      },
      {
        sender: 'grants@devecosystem.example',
        subject: 'Open Ecosystem Innovation Micro-Grant',
        body: 'Your developer tooling caught our review committee’s eye. Claim a founder grant or co-host a hackathon.',
        category: 'opportunity',
        actionOptions: [
          {
            id: 'claim_grant',
            label: 'Claim Ecosystem Grant (+$240)',
            cashDelta: 240,
            reputationDelta: 3,
            summary: 'Received non-dilutive ecosystem grant funds.',
          },
          {
            id: 'sponsor_hack',
            label: 'Co-Host Hackathon (-$100, +9 Rep)',
            cashDelta: -100,
            reputationDelta: 9,
            summary: 'Attracted top engineering talent at the community hackathon.',
            requiresFunds: true,
          },
        ],
      },
    ],
  },

  finance: {
    id: 'finance',
    name: 'Finance Firm',
    tagline: 'Advise corporate treasuries, structure M&A deals, and capture advisory fees.',
    baseTickIncome: 80,
    volatilityBias: 1.05,
    themeColors: {
      primary: '#10b981',
      accent: '#f59e0b',
      floor: '#062019',
      sky: '#02120e',
    },
    threeDStyle: 'trading_floor',
    upgradeTracks: {
      talent: {
        label: 'Quantitative Analysts',
        description: 'Recruit elite financial modelers (+35% base tick/tier).',
      },
      infrastructure: {
        label: 'Trading Floor Terminals',
        description: 'Build glass desks and low-latency feeds (+45% base tick/tier & 3D expansion).',
      },
      marketing: {
        label: 'Institutional Advisory',
        description: 'Win sovereign and corporate mandates (+8 reputation now & +20% email reward/tier).',
      },
      automation: {
        label: 'Algorithmic Risk Desk',
        description: 'Automate compliance and execution (+25% tick yield/tier & orbital AI drones).',
      },
    },
    starterEmails: [
      {
        sender: 'cfo@meridian-logistics.example',
        subject: 'Debt Restructuring Mandate Inquiry',
        body: 'Meridian Logistics needs an advisor to refinance $40M in credit lines before quarter close.',
        category: 'client',
        actionOptions: [
          {
            id: 'advisory_retainer',
            label: 'Take Fixed Retainer (+$360)',
            cashDelta: 360,
            reputationDelta: 5,
            summary: 'Structured a clean refinancing package for Meridian Logistics.',
          },
          {
            id: 'full_audit',
            label: 'Commission Deep Audit (-$160, +11 Rep)',
            cashDelta: -160,
            reputationDelta: 11,
            summary: 'Uncovered hidden savings and earned rave board references.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'compliance@finwatch.example',
        subject: 'Quarterly Reporting Verification',
        body: 'Regulators requested updated disclosures for two cross-border treasury clients.',
        category: 'operations',
        actionOptions: [
          {
            id: 'external_counsel',
            label: 'Engage External Counsel (-$140, +7 Rep)',
            cashDelta: -140,
            reputationDelta: 7,
            summary: 'Filed spotless disclosures ahead of the deadline.',
            requiresFunds: true,
          },
          {
            id: 'internal_rush',
            label: 'Handle Internally (+$50, -4 Rep)',
            cashDelta: 50,
            reputationDelta: -4,
            summary: 'Completed filing internally with minor follow-up queries.',
          },
        ],
      },
      {
        sender: 'syndicate@capitalbridge.example',
        subject: 'Bridge Underwriting Fee Share',
        body: 'CapitalBridge invites your firm to co-manage an investment-grade commercial paper placement.',
        category: 'opportunity',
        actionOptions: [
          {
            id: 'co_manage',
            label: 'Co-Manage Placement (+$290)',
            cashDelta: 290,
            reputationDelta: 4,
            summary: 'Collected underwriting fees on an oversubscribed issuance.',
          },
          {
            id: 'pass_for_exclusive',
            label: 'Host Private LP Briefing (-$120, +9 Rep)',
            cashDelta: -120,
            reputationDelta: 9,
            summary: 'Built deep institutional trust with anchor family offices.',
            requiresFunds: true,
          },
        ],
      },
    ],
  },

  investments: {
    id: 'investments',
    name: 'Investment Fund',
    tagline: 'Allocate capital across public equities, venture syndicates, and macro themes.',
    baseTickIncome: 90,
    volatilityBias: 1.2,
    themeColors: {
      primary: '#a855f7',
      accent: '#38bdf8',
      floor: '#170f29',
      sky: '#090414',
    },
    threeDStyle: 'hedge_penthouse',
    upgradeTracks: {
      talent: {
        label: 'Portfolio Managers',
        description: 'Add sector specialists for alpha generation (+35% base tick/tier).',
      },
      infrastructure: {
        label: 'Holographic Data Center',
        description: 'Upgrade real-time market telemetry (+45% base tick/tier & 3D expansion).',
      },
      marketing: {
        label: 'LP Investor Relations',
        description: 'Attract institutional endowments (+8 reputation now & +20% email reward/tier).',
      },
      automation: {
        label: 'Quant Execution Engine',
        description: 'Automate rebalancing and signal triage (+25% tick yield/tier & orbital AI drones).',
      },
    },
    starterEmails: [
      {
        sender: 'gp@nordic-endowment.example',
        subject: 'Anchor LP Allocation Consideration',
        body: 'Our endowment committee is reviewing emerging multi-strategy funds for a test mandate.',
        category: 'client',
        actionOptions: [
          {
            id: 'accept_mandate',
            label: 'Onboard Starter Mandate (+$380)',
            cashDelta: 380,
            reputationDelta: 5,
            summary: 'Booked management fees on a fresh endowment allocation.',
          },
          {
            id: 'custom_risk_memo',
            label: 'Publish Stress-Test Memo (-$170, +10 Rep)',
            cashDelta: -170,
            reputationDelta: 10,
            summary: 'Impressed institutional allocators with transparent downside modeling.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'research@alphafeed.example',
        subject: 'Pre-IPO Secondary Block Offer',
        body: 'An early employee is selling discounted secondary shares in an AI infrastructure leader.',
        category: 'market',
        actionOptions: [
          {
            id: 'broker_flip',
            label: 'Syndicate for Carry Fee (+$275)',
            cashDelta: 275,
            reputationDelta: 3,
            summary: 'Earned immediate syndication fees placing the secondary block.',
          },
          {
            id: 'diligence_pass',
            label: 'Fund Independent Audit (-$110, +8 Rep)',
            cashDelta: -110,
            reputationDelta: 8,
            summary: 'Avoided governance red flags and earned LP praise.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'desk@macro-pulse.example',
        subject: 'Volatility Spike Hedging Window',
        body: 'Implied volatility jumped across tech benchmarks. Adjust fund hedges before the bell.',
        category: 'crisis',
        actionOptions: [
          {
            id: 'buy_protection',
            label: 'Purchase Tail Protection (-$150, +6 Rep)',
            cashDelta: -150,
            reputationDelta: 6,
            summary: 'Preserved capital smoothly during a turbulent market swing.',
            requiresFunds: true,
          },
          {
            id: 'harvest_premium',
            label: 'Sell Covered Calls (+$190, -4 Rep)',
            cashDelta: 190,
            reputationDelta: -4,
            summary: 'Booked option premium while taking higher tail exposure.',
          },
        ],
      },
    ],
  },

  bank: {
    id: 'bank',
    name: 'Commercial Bank',
    tagline: 'Grow deposits, underwrite commercial loans, and fortify vault reserves.',
    baseTickIncome: 75,
    volatilityBias: 0.85,
    themeColors: {
      primary: '#f59e0b',
      accent: '#fde047',
      floor: '#1c160c',
      sky: '#0c0904',
    },
    threeDStyle: 'marble_vault',
    upgradeTracks: {
      talent: {
        label: 'Senior Underwriters',
        description: 'Sharpen credit underwriting and net interest spread (+35% base tick/tier).',
      },
      infrastructure: {
        label: 'Marble Atrium & Vaults',
        description: 'Expand branches and armored vault capacity (+45% base tick/tier & 3D expansion).',
      },
      marketing: {
        label: 'Private Banking Guild',
        description: 'Win high-trust commercial depositors (+8 reputation now & +20% email reward/tier).',
      },
      automation: {
        label: 'Core Ledger AI',
        description: 'Automate fraud screening and settlements (+25% tick yield/tier & orbital AI drones).',
      },
    },
    starterEmails: [
      {
        sender: 'treasury@metro-builders.example',
        subject: 'Commercial Construction Credit Line',
        body: 'Metro Builders requests an equipment credit facility backed by municipal contracts.',
        category: 'client',
        actionOptions: [
          {
            id: 'originate_loan',
            label: 'Collect Origination Fee (+$340)',
            cashDelta: 340,
            reputationDelta: 4,
            summary: 'Originated a well-collateralized commercial facility.',
          },
          {
            id: 'escrow_reserve',
            label: 'Establish Green Escrow (-$140, +10 Rep)',
            cashDelta: -140,
            reputationDelta: 10,
            summary: 'Launched a flagship municipal escrow program.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'security@clearinghouse.example',
        subject: 'Wire Fraud Anomaly Flagged',
        body: 'Our clearing monitor flagged an unusual cross-border batch awaiting manual release.',
        category: 'crisis',
        actionOptions: [
          {
            id: 'freeze_verify',
            label: 'Run Forensic Verification (-$120, +8 Rep)',
            cashDelta: -120,
            reputationDelta: 8,
            summary: 'Intercepted a spoofed wire and protected depositor trust.',
            requiresFunds: true,
          },
          {
            id: 'fast_clear',
            label: 'Fast-Clear Routine Batch (+$90, -6 Rep)',
            cashDelta: 90,
            reputationDelta: -6,
            summary: 'Collected wire fees quickly, though auditors noted the rushed signoff.',
          },
        ],
      },
      {
        sender: 'deposits@civic-trust.example',
        subject: 'Municipal Payroll Account RFP',
        body: 'The city treasury is selecting a commercial bank to handle regional payroll deposits.',
        category: 'opportunity',
        actionOptions: [
          {
            id: 'standard_bid',
            label: 'Submit Standard Treasury Bid (+$260)',
            cashDelta: 260,
            reputationDelta: 4,
            summary: 'Secured recurring municipal deposit inflows.',
          },
          {
            id: 'fee_waiver_bid',
            label: 'Offer Zero-Fee Civic Tier (-$90, +9 Rep)',
            cashDelta: -90,
            reputationDelta: 9,
            summary: 'Earned widespread civic goodwill and press coverage.',
            requiresFunds: true,
          },
        ],
      },
    ],
  },

  college: {
    id: 'college',
    name: 'College / University',
    tagline: 'Attract brilliant scholars, grow endowment grants, and expand campus facilities.',
    baseTickIncome: 70,
    volatilityBias: 0.8,
    themeColors: {
      primary: '#ef4444',
      accent: '#fbbf24',
      floor: '#1f1113',
      sky: '#0e0607',
    },
    threeDStyle: 'academic_quad',
    upgradeTracks: {
      talent: {
        label: 'Distinguished Faculty',
        description: 'Recruit Nobel-caliber professors and deans (+35% base tick/tier).',
      },
      infrastructure: {
        label: 'Campus Quad & Labs',
        description: 'Build lecture halls, clocktowers, and libraries (+45% base tick/tier & 3D expansion).',
      },
      marketing: {
        label: 'Alumni & Admissions',
        description: 'Boost endowment gifts and rankings (+8 reputation now & +20% email reward/tier).',
      },
      automation: {
        label: 'Smart Campus OS',
        description: 'Automate admissions and research grants (+25% tick yield/tier & orbital AI drones).',
      },
    },
    starterEmails: [
      {
        sender: 'grants@national-science.example',
        subject: 'Applied Robotics Research Fellowship',
        body: 'The National Science Board wants to fund a multi-year undergraduate research fellowship on your campus.',
        category: 'opportunity',
        actionOptions: [
          {
            id: 'accept_fellowship',
            label: 'Accept Grant Overhead (+$310)',
            cashDelta: 310,
            reputationDelta: 6,
            summary: 'Secured federal research funding and campus prestige.',
          },
          {
            id: 'match_equipment',
            label: 'Match Lab Equipment (-$150, +12 Rep)',
            cashDelta: -150,
            reputationDelta: 12,
            summary: 'Outfitted a showcase student robotics wing.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'alumni@founders-guild.example',
        subject: 'Annual Founders Gala Pledge',
        body: 'Early alumni want to sponsor scholarships or modernize the central library.',
        category: 'client',
        actionOptions: [
          {
            id: 'unrestricted_gift',
            label: 'Direct to Operating Budget (+$270)',
            cashDelta: 270,
            reputationDelta: 3,
            summary: 'Bolstered campus reserves with an unrestricted alumni gift.',
          },
          {
            id: 'merit_scholarships',
            label: 'Fund Merit Scholarships (-$110, +10 Rep)',
            cashDelta: -110,
            reputationDelta: 10,
            summary: 'Lifted yield rate among top incoming applicants.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'housing@student-union.example',
        subject: 'Dormitory Wi-Fi & Cooling Upgrade',
        body: 'Students petitioned for upgraded residence hall climate control and gigabit mesh.',
        category: 'crisis',
        actionOptions: [
          {
            id: 'upgrade_dorms',
            label: 'Modernize Dorms Now (-$130, +8 Rep)',
            cashDelta: -130,
            reputationDelta: 8,
            summary: 'Student satisfaction soared after rapid campus upgrades.',
            requiresFunds: true,
          },
          {
            id: 'defer_maintenance',
            label: 'Defer Until Summer (+$45, -5 Rep)',
            cashDelta: 45,
            reputationDelta: -5,
            summary: 'Preserved cash this term, though campus paper ran an editorial.',
          },
        ],
      },
    ],
  },

  ai_lab: {
    id: 'ai_lab',
    name: 'AI Research Lab',
    tagline: 'Train frontier models, license inference APIs, and pioneer autonomous systems.',
    baseTickIncome: 85,
    volatilityBias: 1.25,
    themeColors: {
      primary: '#22d3ee',
      accent: '#c084fc',
      floor: '#081b26',
      sky: '#030b12',
    },
    threeDStyle: 'neural_chamber',
    upgradeTracks: {
      talent: {
        label: 'Research Scientists',
        description: 'Hire alignment and systems researchers (+35% base tick/tier).',
      },
      infrastructure: {
        label: 'Liquid-Cooled GPU Clusters',
        description: 'Scale tensor compute racks (+45% base tick/tier & 3D expansion).',
      },
      marketing: {
        label: 'Frontier Benchmark Demos',
        description: 'Lead benchmarks and API adoption (+8 reputation now & +20% email reward/tier).',
      },
      automation: {
        label: 'Self-Evaluating Agents',
        description: 'Automate synthetic evals and tuning (+25% tick yield/tier & orbital AI drones).',
      },
    },
    starterEmails: [
      {
        sender: 'api-deals@biomed-nexus.example',
        subject: 'Protein Reasoning API License',
        body: 'BioMed Nexus wants dedicated inference throughput from your lab for drug discovery screening.',
        category: 'client',
        actionOptions: [
          {
            id: 'license_api',
            label: 'Sign Inference License (+$350)',
            cashDelta: 350,
            reputationDelta: 5,
            summary: 'Activated high-margin enterprise token licensing.',
          },
          {
            id: 'safety_evals',
            label: 'Run Bio-Safety Red-Teaming (-$160, +11 Rep)',
            cashDelta: -160,
            reputationDelta: 11,
            summary: 'Published rigorous safety benchmarks that won industry trust.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'compute@tensorgrid.example',
        subject: 'Spot H200 Cluster Auction',
        body: 'A neighboring datacenter released excess liquid-cooled compute capacity for 48 hours.',
        category: 'opportunity',
        actionOptions: [
          {
            id: 'resell_quota',
            label: 'Broker Reserved Quota (+$250)',
            cashDelta: 250,
            reputationDelta: 2,
            summary: 'Monetized idle training windows via partner compute credits.',
          },
          {
            id: 'train_checkpoint',
            label: 'Train Reasoning Checkpoint (-$180, +10 Rep)',
            cashDelta: -180,
            reputationDelta: 10,
            summary: 'Released a breakthrough checkpoint topping open evals.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'evals@openbench.example',
        subject: 'Hallucination Regression Report',
        body: 'Community evaluators flagged edge-case citation drift in your latest preview weights.',
        category: 'crisis',
        actionOptions: [
          {
            id: 'patch_weights',
            label: 'Ship Verified Patch (-$120, +7 Rep)',
            cashDelta: -120,
            reputationDelta: 7,
            summary: 'Rolled out grounded retrieval weights within 6 hours.',
            requiresFunds: true,
          },
          {
            id: 'add_disclaimer',
            label: 'Update Model Card Only (+$30, -5 Rep)',
            cashDelta: 30,
            reputationDelta: -5,
            summary: 'Saved compute spend, though developer forums noted the caveat.',
          },
        ],
      },
    ],
  },

  custom: {
    id: 'custom',
    name: 'Custom Venture',
    tagline: 'Design your own bespoke venture, define your niche, and build an empire from $1,000.',
    baseTickIncome: 72,
    volatilityBias: 1.0,
    themeColors: {
      primary: '#f97316',
      accent: '#2dd4bf',
      floor: '#1c120c',
      sky: '#0c0704',
    },
    threeDStyle: 'modular_hq',
    upgradeTracks: {
      talent: {
        label: 'Core Founding Team',
        description: 'Hire versatile operators for your venture (+35% base tick/tier).',
      },
      infrastructure: {
        label: 'Modular HQ Expansion',
        description: 'Build out studios, labs, and equipment (+45% base tick/tier & 3D expansion).',
      },
      marketing: {
        label: 'Brand & Partnerships',
        description: 'Amplify market presence (+8 reputation now & +20% email reward/tier).',
      },
      automation: {
        label: 'Autonomous Ops Stack',
        description: 'Deploy AI workflows across operations (+25% tick yield/tier & orbital AI drones).',
      },
    },
    starterEmails: [
      {
        sender: 'partners@catalyst-studio.example',
        subject: 'Launch Partner Pilot Proposal',
        body: 'Catalyst Studio loves your custom venture thesis and wants to co-launch a flagship pilot.',
        category: 'client',
        actionOptions: [
          {
            id: 'launch_pilot',
            label: 'Launch Commercial Pilot (+$330)',
            cashDelta: 330,
            reputationDelta: 5,
            summary: 'Closed your venture’s first commercial milestone.',
          },
          {
            id: 'brand_showcase',
            label: 'Produce Showcase Demo (-$140, +10 Rep)',
            cashDelta: -140,
            reputationDelta: 10,
            summary: 'Turned your venture showcase into a viral industry talking point.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'press@venture-wire.example',
        subject: 'Founder Spotlight Interview',
        body: 'VentureWire wants to profile your unconventional business model in their Friday digest.',
        category: 'opportunity',
        actionOptions: [
          {
            id: 'syndicate_story',
            label: 'Share Revenue Milestones (+$230)',
            cashDelta: 230,
            reputationDelta: 4,
            summary: 'Inbound leads surged following the feature.',
          },
          {
            id: 'host_open_house',
            label: 'Host HQ Open House (-$100, +9 Rep)',
            cashDelta: -100,
            reputationDelta: 9,
            summary: 'Converted visiting angels and partners into vocal champions.',
            requiresFunds: true,
          },
        ],
      },
      {
        sender: 'supply@vendor-ops.example',
        subject: 'Fulfillment Bottleneck Warning',
        body: 'Early demand is outpacing vendor SLAs. Expedite backup suppliers or stagger customer deliveries.',
        category: 'crisis',
        actionOptions: [
          {
            id: 'expedite_backup',
            label: 'Engage Backup Vendor (-$125, +7 Rep)',
            cashDelta: -125,
            reputationDelta: 7,
            summary: 'Maintained 100% on-time delivery despite surging orders.',
            requiresFunds: true,
          },
          {
            id: 'stagger_queue',
            label: 'Stagger Fulfillment (+$40, -4 Rep)',
            cashDelta: 40,
            reputationDelta: -4,
            summary: 'Protected cash margins while extending wait times slightly.',
          },
        ],
      },
    ],
  },
};

export function isValidBusinessType(value: unknown): value is BusinessTypeId {
  return (
    typeof value === 'string' &&
    (BUSINESS_TYPE_IDS as readonly string[]).includes(value)
  );
}

export function getBusinessDefinition(
  businessType: BusinessTypeId
): BusinessTypeDefinition {
  return BUSINESS_CATALOG[businessType] ?? BUSINESS_CATALOG.custom;
}

export function listBusinessDefinitions(): BusinessTypeDefinition[] {
  return BUSINESS_TYPE_IDS.map((id) => BUSINESS_CATALOG[id]);
}
