// Metro turns an imported image or font into an asset id.
declare module '*.png' {
  const asset: number;
  export default asset;
}
declare module '*.ttf' {
  const asset: number;
  export default asset;
}
