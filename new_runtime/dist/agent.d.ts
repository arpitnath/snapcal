import type { AgentEvent, Message } from "./cortex/types.js";
export interface AnalysisOptions {
    history?: Message[];
    onEvent?: (event: AgentEvent) => void;
    signal?: AbortSignal;
}
export declare function runAnalysis(photoBase64: string, options?: AnalysisOptions): Promise<{
    response: string;
    events: AgentEvent[];
}>;
export declare function sendMessage(message: string, options?: AnalysisOptions): Promise<{
    response: string;
    events: AgentEvent[];
}>;
