/**
 * Components that synchronized MDX may use. Both the MDX validator and the
 * docs contract check read this list, so an approved component cannot drift
 * into the contract without validation, or into code without documentation.
 */
export const allowedComponents = new Set([
  'ArchitectureStack',
  'Callout',
  'ComparePanel',
  'DataChart',
  'EvidenceFlow',
  'InteractiveHtml',
  'KeyPoints',
  'MediaVideo',
  'OptionTabs',
  'ProcessSteps',
  'StatStrip',
  'TraceExplorer'
])
