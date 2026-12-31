// Style files a part imports; Vite reads them.
declare module "*.css";
declare module "*.module.css" { const names: Record<string, string>; export default names; }
