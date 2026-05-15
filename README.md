<div align="center">

# Mukas Trading Hub

Suíte web para simulação e análise de cenários de trading, com foco em prop firms, payouts, gestão de risco, drawdown, RRR, metas operacionais e planejamento de desempenho.

Projeto front-end desenvolvido para centralizar cálculos, simuladores, painéis e ferramentas de apoio para estudo de performance operacional em trading.

<br>

[![Projeto Online](https://img.shields.io/badge/Projeto%20Online-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://mukas-trading-hub.vercel.app/)
[![GitHub](https://img.shields.io/badge/Repositório-GitHub-181717?style=for-the-badge&logo=github)](https://github.com/MuriloPortoPereira/mukas-trading-hub)
[![Status](https://img.shields.io/badge/status-em%20evolução-22c55e?style=for-the-badge)](#roadmap)
[![License](https://img.shields.io/badge/licença-MIT-blue?style=for-the-badge)](./LICENSE)

</div>

---

## Demonstração

| Acesso | Link |
|---|---|
| Projeto online | [https://mukas-trading-hub.vercel.app/](https://mukas-trading-hub.vercel.app/) |
| Repositório | [https://github.com/MuriloPortoPereira/mukas-trading-hub](https://github.com/MuriloPortoPereira/mukas-trading-hub) |

---

## Preview da interface

![Preview do Mukas Trading Hub](https://drive.google.com/uc?export=view&id=1sEj-KRzBhrjVJEqPYGNYhnMZJVs2y317)

Caso a imagem não carregue no GitHub, acesse pelo link abaixo:

[Visualizar screenshot no Google Drive](https://drive.google.com/file/d/1sEj-KRzBhrjVJEqPYGNYhnMZJVs2y317/view?usp=sharing)

---

## Visão geral

O **Mukas Trading Hub** é uma suíte web para estudo, simulação e análise de cenários de trading.

O projeto reúne simuladores, calculadoras e painéis voltados para traders que desejam avaliar risco, payout, drawdown, metas, relação risco-retorno e consistência operacional antes de tomar decisões.

A proposta da versão atual é entregar uma aplicação funcional, publicada como site estático, mantendo uma base organizada para evolução futura.

A ferramenta foi pensada principalmente para:

- traders que estudam prop firms;
- operadores que precisam simular payouts;
- pessoas que querem entender risco por operação;
- traders que acompanham metas de avaliação;
- estudantes de gestão de risco e performance;
- usuários que desejam comparar cenários operacionais.

---

## Objetivo do projeto

O objetivo do **Mukas Trading Hub** é disponibilizar uma ferramenta educacional e analítica para explorar cenários de risco, payout, metas e consistência operacional em contas de trading.

A aplicação permite transformar cálculos que normalmente ficariam espalhados em planilhas, anotações ou calculadoras isoladas em uma interface única e mais visual.

---

## Problema que o projeto resolve

Grande parte das análises de trading é feita de forma fragmentada.

Muitos traders precisam calcular manualmente:

| Cálculo | Dificuldade |
|---|---|
| Payout | Entender quanto realmente será recebido após percentuais e descontos |
| Drawdown | Avaliar o limite de perda permitido antes da quebra da conta |
| Risco por operação | Ajustar exposição sem comprometer a conta |
| RRR | Medir se o alvo compensa o risco assumido |
| Metas | Estimar quantos trades são necessários para atingir um objetivo |
| Prop firms | Comparar regras de contas, fases e modelos de avaliação |

O **Mukas Trading Hub** concentra esses cenários em uma única interface, facilitando estudos, comparações e planejamento operacional.

---

## Funcionalidades principais

| Módulo | Funcionalidades |
|---|---|
| PropFirm Simulator | Simulação de payouts, metas, risco, drawdown e contas de avaliação |
| Multi-Payout | Comparação entre diferentes percentuais de payout |
| Calculadora | Cálculos de risco, RRR, drawdown, metas e projeções |
| Grandes Contas | Simulações para contas maiores e diferentes objetivos |
| 2 Fases | Simulação de desafios com duas fases |
| 1 Fase | Simulação de desafios com fase única |
| Instant Funding | Cenários para contas instantâneas |
| RRR Unificado | Análise de relação risco-retorno |
| Plano de Trade | Apoio ao planejamento operacional |
| Trade Simulator | Simulações de performance e cenários operacionais |
| Ferramentas Mentais | Apoio à disciplina e tomada de decisão |
| Tooltips | Explicações embutidas para campos e métricas |
| Cotação USD/BRL | Conversão de valores com referência em dólar e real |
| Gráficos | Visualizações com Chart.js |

---

## Screenshots

### Trade Simulator

![Trade Simulator](./assets/screenshots/trade-simulator.png)

### PropFirm Simulator

![PropFirm Simulator](./assets/screenshots/propfirm-simulator.png)

### Ferramentas Mentais

![Ferramentas Mentais](./assets/screenshots/mental-tools.png)

### Plano de Trade

![Plano de Trade](./assets/screenshots/trade-plan.png)

---

## Tecnologias utilizadas

<div align="center">

![HTML5](https://img.shields.io/badge/HTML5-111827?style=for-the-badge&logo=html5)
![CSS3](https://img.shields.io/badge/CSS3-111827?style=for-the-badge&logo=css3&logoColor=1572B6)
![JavaScript](https://img.shields.io/badge/JavaScript-111827?style=for-the-badge&logo=javascript)
![Chart.js](https://img.shields.io/badge/Chart.js-111827?style=for-the-badge&logo=chartdotjs)
![Vercel](https://img.shields.io/badge/Vercel-111827?style=for-the-badge&logo=vercel)

</div>

| Tecnologia | Uso no projeto |
|---|---|
| HTML5 | Estrutura principal da aplicação |
| CSS3 | Estilização, layout e identidade visual |
| JavaScript | Cálculos, interações, simulações, abas e regras do hub |
| Chart.js | Gráficos e visualizações de dados |
| LocalStorage | Persistência local de configurações e preferências |
| API USD/BRL | Consulta externa de cotação |
| Vercel | Deploy da aplicação estática |

---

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

| Arquivo/Pasta | Função |
|---|---|
| `index.html` | Versão funcional standalone da aplicação |
| `assets/css/studyhub-scope.css` | CSS modular preservado para refatoração futura |
| `assets/js/studyhub-markup.js` | Marcação modular preservada para evolução do projeto |
| `assets/js/studyhub-runtime.js` | Lógica modular preservada para evolução do projeto |
| `assets/screenshots/` | Capturas reais da interface |
| `docs/TOOLTIP_DRAFT.md` | Rascunho técnico dos tooltips e explicações dos campos |

O `index.html` continua sendo a fonte funcional da V1.0.

Os arquivos em `assets/css` e `assets/js` permanecem organizados para uma futura separação do CSS e JavaScript inline, sem comprometer a publicação imediata.

---

## Como rodar localmente

Clone o repositório:

```bash
git clone https://github.com/MuriloPortoPereira/mukas-trading-hub.git
```

Acesse a pasta:

```bash
cd mukas-trading-hub
```

Rode um servidor local:

```bash
python -m http.server 8000
```

Depois acesse no navegador:

```text
http://localhost:8000
```

Checklist recomendado:

- `index.html` abre corretamente;
- layout carrega;
- módulos aparecem;
- abas funcionam;
- cálculos funcionam;
- gráficos não quebram;
- cotação manual funciona;
- se a API de cotação falhar, o app continua utilizável;
- console não exibe erro crítico.

---

## Deploy

O projeto está publicado na Vercel:

```text
https://mukas-trading-hub.vercel.app/
```

Configuração recomendada para deploy:

| Campo | Configuração |
|---|---|
| Framework Preset | Other |
| Build Command | vazio |
| Output Directory | vazio ou `.` |
| Root Directory | raiz do projeto |

Como a V1.0 é standalone, não há necessidade de backend, etapa de build obrigatória ou framework específico para a primeira publicação.

---

## Decisões técnicas

A primeira versão foi publicada como uma aplicação standalone para garantir funcionamento rápido, deploy simples e facilidade de demonstração.

Principais decisões:

| Decisão | Motivo |
|---|---|
| `index.html` funcional na raiz | Facilita deploy na Vercel |
| Projeto estático | Elimina necessidade de backend |
| Chart.js via CDN | Permite gráficos sem build step |
| Arquivos modulares preservados | Prepara a base para refatoração futura |
| Tooltips documentados | Facilita evolução e entendimento dos cálculos |
| API externa de cotação | Permite referência dinâmica para USD/BRL |

---

## Aprendizados do projeto

Durante o desenvolvimento e organização deste projeto, foram praticados conceitos como:

- estruturação de aplicação front-end sem framework;
- organização de módulos e abas;
- criação de simuladores financeiros;
- manipulação de dados no navegador;
- construção de tabelas dinâmicas;
- uso de gráficos com Chart.js;
- integração com API externa de cotação;
- documentação de tooltips e regras de cálculo;
- preparação de projeto para portfólio técnico;
- publicação de aplicação estática na Vercel.

---

## Roadmap

Melhorias planejadas para próximas versões:

| Versão | Melhorias |
|---|---|
| V1.0 | Versão standalone funcional |
| V1.1 | Refatoração estrutural do CSS e JavaScript |
| V1.2 | Melhorias de UX e responsividade |
| V1.3 | Finalização da documentação técnica dos tooltips |
| V1.4 | Persistência e exportação de cenários |
| V1.5 | Separação modular por arquivos |
| V1.6 | Otimização das tabelas para telas menores |
| V1.7 | Possível migração futura para React ou arquitetura componentizada |

---

## Aviso educacional e financeiro

Este projeto possui finalidade educacional, analítica e organizacional.

Ele não representa recomendação de investimento, promessa de rentabilidade ou aconselhamento financeiro.

Os dados, cálculos e visualizações devem ser utilizados apenas como apoio para estudo, organização pessoal e análise operacional.

---

## Autor

Desenvolvido por **Murilo Porto Pereira**.

| Canal | Link |
|---|---|
| GitHub | [MuriloPortoPereira](https://github.com/MuriloPortoPereira) |
| Projeto online | [Mukas Trading Hub](https://mukas-trading-hub.vercel.app/) |
| Repositório | [mukas-trading-hub](https://github.com/MuriloPortoPereira/mukas-trading-hub) |

---

## Licença

Este projeto está distribuído sob a licença MIT.

Consulte o arquivo [LICENSE](./LICENSE) para mais detalhes.
