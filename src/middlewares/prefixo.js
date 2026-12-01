// Remove o prefixo público (ex.: /vagas/gateway) quando ele chega junto no caminho.
export function removerPrefixo(prefixo) {
  return (req, _res, next) => {
    const url = req.url;
    if (prefixo && (url === prefixo || url.startsWith(`${prefixo}/`) || url.startsWith(`${prefixo}?`))) {
      let novo = url.slice(prefixo.length) || '/';
      if (novo.startsWith('?')) novo = `/${novo}`;
      req.url = novo;
      req.originalUrl = novo; // o proxy usa originalUrl para montar o caminho enviado ao serviço
    }
    next();
  };
}
