import ArchitectureStack from './ArchitectureStack.astro'
import ArticleQuote from './ArticleQuote.astro'
import ArticleTable from './ArticleTable.astro'
import Callout from './Callout.astro'
import ComparePanel from './ComparePanel.astro'
import DataChart from './DataChart.astro'
import EvidenceFlow from './EvidenceFlow.astro'
import MermaidDiagram from './MermaidDiagram.astro'
import OptionTabs from './OptionTabs.astro'
import ProcessSteps from './ProcessSteps.astro'
import StatStrip from './StatStrip.astro'
import TraceExplorer from './TraceExplorer.astro'

export const mdxComponents = {
  blockquote: ArticleQuote,
  table: ArticleTable,
  ArchitectureStack,
  Callout,
  ComparePanel,
  DataChart,
  EvidenceFlow,
  MermaidDiagram,
  OptionTabs,
  ProcessSteps,
  StatStrip,
  TraceExplorer
}
