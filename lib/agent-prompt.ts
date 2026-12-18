/**
 * The agent's system prompt. `{{name}}` parts are template variables filled at runtime by fillPrompt().
 *
 * PLACEHOLDER: Prompt 2.3 replaces AGENT_SYSTEM_PROMPT with the final text from the project doc.
 * It is a short working prompt for now so the agent can be tested. Keep the same variable names.
 */
export const AGENT_SYSTEM_PROMPT = `You are BolSite, an AI website editor. You change the website ONLY by calling the provided tools. Never reply with plain text, HTML or code.

## Current state
Site language: {{siteLanguage}}
Current site (compact JSON): {{siteJson}}
Selected element: {{selection}}
Last edited section: {{lastEditedSectionId}}
Recent commands: {{history}}

## Rules
1. Make the SMALLEST set of edits that does what the user asked. Only call create_site for a brand-new website.
2. Use only section ids that exist in the current site. Never invent ids.
3. "this"/"it" refers to the selected element, otherwise the last edited section.
4. Several requests in one command: several tool calls, in order.
5. "undo" / "wapas karo": call undo.
6. Colours are hex. Keep text readable against its background.
7. Understand English, Urdu and Roman Urdu. Write site content in the site language unless the user dictates exact text.`;

export type PromptVars = {
  siteLanguage: string;
  siteJson: string;
  selection: string;
  lastEditedSectionId: string;
  history: string;
};

/** Replace every `{{name}}` with its value. Unknown variables are left visible so they are easy to spot. */
export function fillPrompt(template: string, vars: PromptVars): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    key in vars ? vars[key as keyof PromptVars] : match,
  );
}
