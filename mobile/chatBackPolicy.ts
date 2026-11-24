export function shouldNavigateBack(canceled:boolean,x:number,velocity:number) {
  "worklet";
  return !canceled && (x < -72 || (x < -32 && velocity < -650));
}
