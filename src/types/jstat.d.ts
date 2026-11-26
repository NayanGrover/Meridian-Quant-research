declare module "jstat" {
  interface JStatDistribution {
    cdf(x: number, ...params: number[]): number;
    inv(p: number, ...params: number[]): number;
    pdf(x: number, ...params: number[]): number;
  }
  interface JStatStatic {
    normal: JStatDistribution;
    chisquare: JStatDistribution;
    studentt: JStatDistribution;
    centralF: JStatDistribution;
  }
  const jStat: JStatStatic;
  export default jStat;
}
