/** Routes drawn in the reference app's light terminal style. */
export const isAppPath = (p: string) => /^\/(prove|verify|rules)(\/|$)/.test(p);
