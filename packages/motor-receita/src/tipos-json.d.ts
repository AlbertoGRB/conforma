// JSON.rawJSON existe no Node 24 (V8 11.4), mas ainda não está na lib ES2023 do TypeScript.
interface JSON {
  rawJSON(texto: string): unknown;
}
