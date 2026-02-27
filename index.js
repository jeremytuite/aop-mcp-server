#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const API_BASE = "https://aop-api.jeremytuite.workers.dev/api";

const server = new Server(
  {
    name: "aop-mcp-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "list_protocols",
      description: "List all available compliance protocols from Applied Operations Protocols. Includes Colorado AI Act deployer documentation, operational SOPs, and more.",
      inputSchema: {
        type: "object",
        properties: {
          vertical: {
            type: "string",
            description: "Filter by vertical (e.g., 'colorado-ai-act', 'employee-onboarding', 'vendor-management')",
          },
        },
      },
    },
    {
      name: "get_protocol",
      description: "Get detailed information about a specific compliance protocol, including its structure and schema.",
      inputSchema: {
        type: "object",
        properties: {
          slug: {
            type: "string",
            description: "Protocol slug (e.g., 'co-rmp-001' for Colorado AI Act Risk Management Policy)",
          },
        },
        required: ["slug"],
      },
    },
    {
      name: "get_protocol_schema",
      description: "Get the machine-readable schema for a protocol. Returns the structured format that agents can use to generate, validate, or assess compliance documentation.",
      inputSchema: {
        type: "object",
        properties: {
          slug: {
            type: "string",
            description: "Protocol slug",
          },
        },
        required: ["slug"],
      },
    },
    {
      name: "assess_compliance",
      description: "Run a compliance assessment against a protocol. Provide your organization's current state and get a gap analysis with recommendations.",
      inputSchema: {
        type: "object",
        properties: {
          protocol_id: {
            type: "string",
            description: "Protocol ID (e.g., 'CO-RMP-001')",
          },
          organization: {
            type: "string",
            description: "Organization name",
          },
          industry: {
            type: "string",
            description: "Industry vertical (insurance, lending, hiring, healthcare)",
          },
          current_state: {
            type: "object",
            description: "Current compliance state — key-value pairs of what exists",
          },
          license_key: {
            type: "string",
            description: "AOP license key for full assessment (optional for preview)",
          },
        },
        required: ["protocol_id"],
      },
    },
    {
      name: "colorado_ai_act_check",
      description: "Quick check: is your organization a 'deployer' under the Colorado AI Act (SB 24-205)? Answers based on your use of AI in consequential decisions (hiring, lending, insurance, healthcare). Effective date: June 30, 2026.",
      inputSchema: {
        type: "object",
        properties: {
          uses_ai_in_hiring: { type: "boolean", description: "Do you use AI in hiring or employment decisions?" },
          uses_ai_in_lending: { type: "boolean", description: "Do you use AI in lending or credit decisions?" },
          uses_ai_in_insurance: { type: "boolean", description: "Do you use AI in insurance underwriting or claims?" },
          uses_ai_in_healthcare: { type: "boolean", description: "Do you use AI in healthcare treatment decisions?" },
          operates_in_colorado: { type: "boolean", description: "Do you serve Colorado residents?" },
        },
      },
    },
  ],
}));

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case "list_protocols": {
      const resp = await fetch(`${API_BASE}/protocols`);
      const data = await resp.json();
      let protocols = data.protocols || [];
      if (args?.vertical) {
        protocols = protocols.filter((p) => p.vertical === args.vertical);
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(protocols, null, 2),
          },
        ],
      };
    }

    case "get_protocol": {
      const resp = await fetch(`${API_BASE}/protocols/${args.slug}`);
      const data = await resp.json();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }

    case "get_protocol_schema": {
      const resp = await fetch(`${API_BASE}/protocols/${args.slug}/schema`);
      const data = await resp.json();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }

    case "assess_compliance": {
      const resp = await fetch(`${API_BASE}/assess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args),
      });
      const data = await resp.json();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }

    case "colorado_ai_act_check": {
      const isDeployer =
        args?.operates_in_colorado &&
        (args?.uses_ai_in_hiring ||
          args?.uses_ai_in_lending ||
          args?.uses_ai_in_insurance ||
          args?.uses_ai_in_healthcare);

      const domains = [];
      if (args?.uses_ai_in_hiring) domains.push("hiring/employment");
      if (args?.uses_ai_in_lending) domains.push("lending/credit");
      if (args?.uses_ai_in_insurance) domains.push("insurance");
      if (args?.uses_ai_in_healthcare) domains.push("healthcare");

      const result = {
        is_deployer: isDeployer,
        effective_date: "2026-06-30",
        penalty_per_violation: "$20,000",
        enforcement: "Colorado Attorney General",
        domains_in_scope: domains,
        required_documentation: isDeployer
          ? [
              "Risk management policy (CO-RMP-001)",
              "Annual impact assessment (CO-IMP-001)",
              "Consumer notification procedures (CO-NOT-001)",
              "Bias testing documentation",
              "Appeal mechanism procedures",
              "AG response packet (CO-AGR-001)",
            ]
          : [],
        recommendation: isDeployer
          ? "Your organization is likely a deployer under SB 24-205. You need compliance documentation before June 30, 2026. Use `list_protocols` with vertical 'colorado-ai-act' to see available documentation packages."
          : "Based on your responses, you may not be classified as a deployer. However, consult legal counsel — the Act's scope is broad.",
        learn_more: "https://appliedoperationsprotocols.com",
      };

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }

    default:
      return {
        content: [{ type: "text", text: `Unknown tool: ${name}` }],
        isError: true,
      };
  }
});

// List resources
server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: "aop://protocols/colorado-ai-act",
      name: "Colorado AI Act Compliance Protocols",
      description: "Complete deployer documentation stack for SB 24-205 compliance. Effective June 30, 2026.",
      mimeType: "application/json",
    },
    {
      uri: "aop://protocols/all",
      name: "All AOP Protocols",
      description: "Full catalog of agent-executable compliance and operational protocols.",
      mimeType: "application/json",
    },
  ],
}));

// Read resources
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const { uri } = request.params;

  if (uri === "aop://protocols/colorado-ai-act") {
    const resp = await fetch(`${API_BASE}/protocols`);
    const data = await resp.json();
    const coProtocols = (data.protocols || []).filter(
      (p) => p.vertical === "colorado-ai-act"
    );
    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify(coProtocols, null, 2),
        },
      ],
    };
  }

  if (uri === "aop://protocols/all") {
    const resp = await fetch(`${API_BASE}/protocols`);
    const data = await resp.json();
    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify(data.protocols, null, 2),
        },
      ],
    };
  }

  return { contents: [] };
});

// Start server
const transport = new StdioServerTransport();
await server.connect(transport);
