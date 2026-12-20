(() => {
  const key = location.hash.slice(1);
  if (!/^\d+(-\d+){3}$/.test(key) || !("BroadcastChannel" in window)) return;
  const channel = new BroadcastChannel("lgpd-" + key);
  const context = document.getElementById("contexto");
  const target = document.getElementById("contato");
  const failure = "Não foi possível consultar o contato. Confira o convite ou o e-mail da coordenação e abra o termo novamente pelo cadastro.";
  target.textContent = "Consultando o contato da coordenação…";
  const timer = setTimeout(() => {
    target.textContent = failure;
    channel.close();
  }, 10000);
  channel.onmessage = ({ data }) => {
    if (!data || data === "contact") return;
    clearTimeout(timer);
    channel.close();
    const draft = data.role === "coordinator";
    context.textContent = draft
      ? "Quando seu cadastro for aprovado, você será o contato de privacidade para os participantes da sua equipe. O termo exibirá seu nome e e-mail de acesso."
      : "Para tratar de dados do cadastro de participante ou dos eventos desta equipe, entre em contato com a coordenação indicada.";
    if (data.unavailable) {
      target.textContent = failure;
      return;
    }
    const { name, email } = data.contact || {};
    if (!name || !email) {
      target.textContent = draft
        ? "Preencha nome e e-mail no cadastro e reabra o termo para conferir seu contato."
        : "Informe o e-mail da coordenação no cadastro ou use o convite e reabra o termo para ver o contato.";
      return;
    }
    const link = document.createElement("a");
    link.href = "mailto:" + encodeURIComponent(email).replace("%40", "@");
    link.textContent = email;
    target.replaceChildren(name + " · ", link);
  };
  channel.postMessage("contact");
})();
