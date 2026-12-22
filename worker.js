import { onRequest } from "./functions/api/[[path]].js";

export default {
  fetch(request, env) {
    const next = () => env.ASSETS.fetch(request);
    if (!new URL(request.url).pathname.startsWith("/api/")) return next();
    return onRequest({request, env, next});
  }
};
