const today = new Intl.DateTimeFormat("pt-BR",{weekday:"long",day:"2-digit",month:"long",year:"numeric"}).format(new Date());
document.getElementById("today-label").textContent = today.charAt(0).toUpperCase()+today.slice(1);
const button = document.getElementById("run-button");
const status = document.getElementById("status-message");
button.addEventListener("click",()=>{
  status.textContent = "A estrutura do painel está pronta. A busca automática ainda precisa ser conectada às fontes de notícias.";
});