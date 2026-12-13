import {
  ANALYSIS_SUMMARY_SYSTEM,
  ANALYSIS_SUMMARY_TOOL,
  parseAnalysisInput,
  parseAnalysisSummary,
} from '@shared/analysis-ai'
import { callToolWith } from './ai-engine-call'

/** Riscrive l'analisi (Markdown già composto dal renderer) in requisiti leggibili per la stima. */
export async function summarizeAnalysis(raw: unknown): Promise<string> {
  const { input } = await callToolWith(
    ANALYSIS_SUMMARY_SYSTEM,
    parseAnalysisInput(raw),
    ANALYSIS_SUMMARY_TOOL,
    4096,
  )
  return parseAnalysisSummary(input)
}
