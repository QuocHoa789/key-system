export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Open the local password login on the activation page.
export const startLogin = () => {
  window.location.assign("/?login=admin");
};
