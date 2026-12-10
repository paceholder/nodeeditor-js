import { mount } from "./example.js";

const app = document.getElementById("app");
if (!app) throw new Error("#app is missing");
const dispose = mount(app);
import.meta.hot?.dispose(dispose);
