# Mukas Trading Hub

Mukas Trading Hub é uma suíte web para simulação e análise de cenários de trading, com foco em prop firms, payouts, gestão de risco, drawdown, RRR, metas operacionais e planejamento de desempenho.

## Links do projeto

- Projeto online: Em breve
- Repositório: [Ver no GitHub](https://github.com/SEU-USUARIO/mukas-trading-hub)

## Visão geral

O projeto reúne simuladores, calculadoras e painéis de apoio para estudo de desempenho em trading. A proposta da V1.0 é disponibilizar uma versão standalone, funcional e fácil de publicar, preservando ao mesmo tempo os arquivos modulares que servirão de base para uma refatoração futura.

## Objetivo do projeto

Disponibilizar uma ferramenta educacional e analítica para explorar cenários de risco, payout, metas e consistência operacional em contas de trading, especialmente em contextos de prop firms.

## Problema que resolve

Grande parte das análises de payout, drawdown, risco por operação e metas diárias acaba sendo feita de forma fragmentada em planilhas, anotações e calculadoras isoladas. O Mukas Trading Hub concentra esses cenários em uma única interface web para facilitar estudos, comparações e planejamento.

## Funcionalidades principais

- Simulador de payouts para prop firms
- Comparativo multi-payout
- Calculadora de risco, RRR, drawdown e metas
- Simulação para contas de 1 fase, 2 fases e instant funding
- Plano de trade
- Trade simulator
- Ferramentas mentais
- Tooltips explicativos
- Cotação USD/BRL
- Tabelas e gráficos com Chart.js

## Tecnologias utilizadas

- HTML5
- CSS3
- JavaScript
- Chart.js
- LocalStorage
- API externa de cotação USD/BRL
- Vercel

## Estrutura do projeto

```text
mukas-trading-hub/
├── index.html
├── README.md
├── LICENSE
├── assets/
│   ├── css/
│   │   └── studyhub-scope.css
│   ├── js/
│   │   ├── studyhub-markup.js
│   │   └── studyhub-runtime.js
│   └── screenshots/
│       ├── trade-simulator.png
│       ├── propfirm-simulator.png
│       ├── mental-tools.png
│       └── trade-plan.png
└── docs/
    └── TOOLTIP_DRAFT.md
```

`index.html` continua sendo a fonte funcional da V1.0. Os arquivos em `assets/css` e `assets/js` permanecem organizados para a futura separação do CSS e do JavaScript inline, sem comprometer a publicação imediata.

## Como rodar localmente

Na raiz do projeto, execute:

```bash
python -m http.server 8000
```

Depois abra:

```text
http://localhost:8000
```

Checklist recomendado:

- `index.html` abre corretamente
- layout carrega
- módulos aparecem
- abas funcionam
- cálculos funcionam
- gráficos não quebram
- cotação manual funciona
- se a API de cotação falhar, o app continua utilizável
- console sem erro crítico

## Deploy na Vercel

1. Publique este diretório em um repositório no GitHub.
2. Importe o repositório na Vercel.
3. Mantenha a raiz do projeto como diretório de deploy.
4. Faça o deploy como site estático.
5. Garanta que `index.html` permaneça na raiz.
6. Use `.vercelignore` para evitar o envio de `docs/` e `assets/screenshots/`.

Como a V1.0 é standalone, não há necessidade de backend, build step obrigatório ou framework específico para a primeira publicação.

## Roadmap

- V1.0 — Versão standalone funcional
- V1.1 — Refatoração estrutural
- V1.2 — Melhorias de UX
- V1.3 — Documentação técnica
- V1.4 — Persistência e exportação
- V1.5 — Versão modular

Detalhes em [docs/ROADMAP.md](docs/ROADMAP.md).

## Aviso educacional/financeiro

Este projeto possui finalidade educacional e analítica. Ele não representa recomendação de investimento, promessa de rentabilidade ou aconselhamento financeiro.

## Screenshots

### Trade Simulator

![Trade Simulator](./assets/screenshots/trade-simulator.png)

### PropFirm Simulator

![PropFirm Simulator](./assets/screenshots/propfirm-simulator.png)

### Ferramentas Mentais

![Ferramentas Mentais](./assets/screenshots/mental-tools.png)

### Plano de Trade

![Plano de Trade](./assets/screenshots/trade-plan.png)

## Autor

Murilo Porto Pereira

## Licença

Distribuído sob a licença MIT. Veja [LICENSE](LICENSE).
