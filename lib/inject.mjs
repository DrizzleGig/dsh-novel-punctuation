/**
 * Cordis service dependencies.
 * Tools need `tools`; the remote half needs session/workspace access and Typert.
 */
export const TOOL_INJECT = ["tools"];
export const REMOTE_INJECT = ["agents", "workingDirectory", "typert"];
