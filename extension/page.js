const error = new URLSearchParams(location.search).get("erro");

if (error) {
  document.getElementById("entrando").hidden = true;
  document.getElementById("erro").hidden = false;
  document.getElementById("mensagem").textContent = error;
  document.title = "valbot · não deu pra entrar";
}

const size = 200 * Math.min(Math.max(Math.round(devicePixelRatio || 1), 1), 2);
const canvas = document.createElement("canvas");
canvas.width = canvas.height = size;
const context = canvas.getContext("2d");
const noise = context.createImageData(size, size);
for (let i = 0; i < noise.data.length; i += 4) {
  const v = Math.random() * 255;
  noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = v;
  noise.data[i + 3] = 255;
}
context.putImageData(noise, 0, 0);
document.querySelector(".ground").style.setProperty("--grain", `url(${canvas.toDataURL()})`);
