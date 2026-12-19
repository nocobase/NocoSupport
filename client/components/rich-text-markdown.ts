// Synchronous helpers, including draft normalization, always need the Markdown parser.
// The interactive editor can start with only the schema and serializer for an empty field.
import '@tiptap/markdown';
export * from './rich-text-extensions.js';
