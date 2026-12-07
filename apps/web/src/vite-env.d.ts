/// <reference types="vite/client" />
declare module 'virtual:catalog' {
  import type { CompiledCatalog } from '@hc/catalog/browser';
  const catalog: CompiledCatalog;
  export default catalog;
}
