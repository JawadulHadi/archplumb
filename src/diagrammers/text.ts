/**
 * Names come from the analysed repository and are untrusted. These helpers keep
 * them from breaking out of diagram syntax or injecting markup.
 */
import { hash, slug } from '../core/index.js';

export const label = (text: string): string => text.replace(/[\r\n\t]+/g, ' ').replace(/["`<>\\{}|;#]/g, "'");

const RESERVED =
  /^(end|graph|flowchart|subgraph|class|click|style|linkStyle|classDef|direction|default|participant|actor|note|loop|alt|opt|par|rect|title|accTitle|accDescr|one|many|only|zero|or|to)$/i;

export const nodeId = (text: string): string => {
  const id = slug(text);
  return RESERVED.test(id) || /^\d/.test(id) ? `n_${id}_${hash(text).slice(0, 4)}` : id;
};

/** Declaration of a named entity: reserved or unusual names get a safe ID and a display alias. */
export const entity = (name: string): string => (nodeId(name) === name ? name : `${nodeId(name)}["${label(name)}"]`);

/** A single bare word, as required by ER and class diagram attribute positions. */
export const word = (text: string): string => {
  const out =
    text
      .replace(/\[\]/g, '_array')
      .replace(/[^A-Za-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'unknown';
  return /^\d/.test(out) ? `c_${out}` : out;
};
