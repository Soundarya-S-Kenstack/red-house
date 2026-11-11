/** Public profile URL for an agent: what the QR code and shares point to. */
export const agentProfileUrl = (agent) => `${window.location.origin}/agents/${agent.id}`;
