// Public server & logic door for Ad Attribution, Lead Assignment, and Seller EOD/SLA reporting.
export * from './index.ts'
export {
  assignLeadToSeller,
  canAssignLeads,
  captureAttributedLead,
  getLeadSlaReport,
  recordLeadFirstReply,
  resolveLeadSlaAccess,
  type CapturedLeadEntry,
  type LeadSlaAccess,
  type LeadSlaApiResponse,
  type LeadSlaScope,
  type SerializedChannelRow,
  type SerializedEvaluatedLead,
  type SerializedSellerEodRow,
} from './lead-sla-server.ts'
