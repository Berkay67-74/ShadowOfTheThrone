import "./style.css";
import { Game } from "./game/Game";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("#app bulunamadı");

app.classList.add("h-full", "w-full");

const loading = document.createElement("p");
loading.className = "absolute inset-0 flex items-center justify-center text-stone-400 font-display";
loading.textContent = "Varlıklar yükleniyor…";
app.appendChild(loading);

Game.create(app)
  .then(() => {
    loading.remove();
  })
  .catch((err) => {
    loading.textContent = `Yükleme hatası: ${String(err)}`;
    console.error(err);
  });