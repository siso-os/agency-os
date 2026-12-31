// Style imports, as a host's bundler (Vite, esbuild, webpack) serves them: a CSS module's default export maps class
// names to the bundled ones; a plain .css import has no value. The CSS-module pattern comes first so it wins.
declare module "*.module.css" {
  const classes: { readonly [name: string]: string };
  export default classes;
}
declare module "*.css" {}
