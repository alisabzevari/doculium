export interface AnalysisError {
  message: string;
  phase: 'converted' | 'analyzed';
}
