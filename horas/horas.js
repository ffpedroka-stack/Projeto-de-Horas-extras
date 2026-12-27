'use strict';

(() => {
  const STORAGE_KEY = 'registros-horas-extras';
  const collator = new Intl.Collator('pt-BR');
  const $ = (selector) => document.querySelector(selector);

  const elements = {
    form: $('#formHoras'),
    nome: $('#nome'),
    data: $('#data'),
    inicio: $('#inicio'),
    fim: $('#fim'),
    motivo: $('#motivo'),
    preview: $('#previewHoras'),
    erro: $('#mensagemErro'),
    tabela: $('#corpoTabela'),
    resumo: $('#resumoFuncionarios'),
    total: $('#totalGeral'),
    salvar: $('#btnSalvar'),
    cancelar: $('#btnCancelar'),
    exportar: $('#btnExportar'),
    filtroFuncionario: $('#filtroFuncionario'),
    filtroMes: $('#filtroMes'),
    cardFormulario: $('#cardFormulario')
  };

  let registros = [];
  let editandoId = null;
  let armazenamentoDisponivel = true;

  function mostrarErro(texto) {
    elements.erro.textContent = texto;
    elements.erro.classList.add('show');
  }

  function limparErro() {
    elements.erro.textContent = '';
    elements.erro.classList.remove('show');
  }

  function calcularMinutos(inicio, fim) {
    const formatoHora = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!formatoHora.test(inicio) || !formatoHora.test(fim)) return 0;

    const [horaInicio, minutoInicio] = inicio.split(':').map(Number);
    const [horaFim, minutoFim] = fim.split(':').map(Number);
    let minutos = horaFim * 60 + minutoFim - (horaInicio * 60 + minutoInicio);
    if (minutos < 0) minutos += 24 * 60;
    return minutos;
  }

  function formatarMinutos(minutos) {
    const total = Math.max(0, Math.round(minutos));
    const horas = Math.floor(total / 60);
    const resto = total % 60;
    return `${horas}h${String(resto).padStart(2, '0')}`;
  }

  function formatarData(iso) {
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
  }

  function validarRegistro(item) {
    if (!item || typeof item !== 'object') return null;
    const nome = typeof item.nome === 'string' ? item.nome.trim().slice(0, 80) : '';
    const motivo = typeof item.motivo === 'string' ? item.motivo.trim().slice(0, 140) : '';
    const data = typeof item.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.data) ? item.data : '';
    const inicio = typeof item.inicio === 'string' ? item.inicio : '';
    const fim = typeof item.fim === 'string' ? item.fim : '';
    const minutos = calcularMinutos(inicio, fim);
    if (!nome || !data || !minutos) return null;

    return {
      id: String(item.id ?? gerarId()),
      nome,
      data,
      inicio,
      fim,
      motivo,
      horas: minutos / 60
    };
  }

  let contadorId = 0;
  function gerarId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    contadorId += 1;
    return `${Date.now()}-${contadorId}`;
  }

  function carregarRegistros() {
    try {
      const dados = localStorage.getItem(STORAGE_KEY);
      if (!dados) return;
      const carregados = JSON.parse(dados);
      if (!Array.isArray(carregados)) throw new Error('Formato de dados inválido.');

      registros = carregados.map(validarRegistro).filter(Boolean);
      if (registros.length !== carregados.length) {
        armazenamentoDisponivel = false;
        mostrarErro('Há registros salvos inválidos. Para evitar perda de dados, a edição está bloqueada.');
      }
    } catch (erro) {
      armazenamentoDisponivel = false;
      registros = [];
      mostrarErro('Não foi possível ler os registros salvos neste navegador. Os dados não foram alterados.');
      console.error('Falha ao carregar registros:', erro);
    }
  }

  function persistir(proximosRegistros) {
    if (!armazenamentoDisponivel) {
      mostrarErro('A edição está bloqueada porque os registros salvos não puderam ser lidos.');
      return false;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(proximosRegistros));
      registros = proximosRegistros;
      return true;
    } catch (erro) {
      mostrarErro('Não foi possível salvar neste navegador. Verifique o espaço disponível e tente novamente.');
      console.error('Falha ao salvar registros:', erro);
      return false;
    }
  }

  function atualizarPreview() {
    elements.preview.textContent = formatarMinutos(calcularMinutos(elements.inicio.value, elements.fim.value));
  }

  function obterFiltrados() {
    const funcionario = elements.filtroFuncionario.value;
    const mes = elements.filtroMes.value;
    return registros.filter((registro) =>
      (!funcionario || registro.nome === funcionario) &&
      (!mes || registro.data.startsWith(mes))
    );
  }

  function preencherSelect(select, valores, valorAtual, formatar = (valor) => valor) {
    const fragmento = document.createDocumentFragment();
    const todos = document.createElement('option');
    todos.value = '';
    todos.textContent = 'Todos';
    fragmento.append(todos);

    valores.forEach((valor) => {
      const opcao = document.createElement('option');
      opcao.value = valor;
      opcao.textContent = formatar(valor);
      fragmento.append(opcao);
    });

    select.replaceChildren(fragmento);
    select.value = valores.includes(valorAtual) ? valorAtual : '';
  }

  function atualizarFiltros() {
    const nomes = [...new Set(registros.map((registro) => registro.nome))].sort(collator.compare);
    const meses = [...new Set(registros.map((registro) => registro.data.slice(0, 7)))].sort().reverse();
    preencherSelect(elements.filtroFuncionario, nomes, elements.filtroFuncionario.value);
    preencherSelect(elements.filtroMes, meses, elements.filtroMes.value, (mes) => {
      const [ano, numero] = mes.split('-');
      return `${numero}/${ano}`;
    });
  }

  function criarCelula(texto, classe) {
    const celula = document.createElement('td');
    celula.textContent = texto;
    if (classe) celula.className = classe;
    return celula;
  }

  function criarBotaoAcao(rotulo, classe, id) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = classe;
    botao.dataset.id = id;
    botao.textContent = rotulo;
    return botao;
  }

  function renderizarTabela(lista) {
    if (lista.length === 0) {
      const linha = document.createElement('tr');
      const celula = document.createElement('td');
      celula.colSpan = 6;
      celula.className = 'vazio';
      celula.textContent = registros.length === 0
        ? 'Nenhum registro cadastrado.'
        : 'Nenhum registro encontrado para este filtro.';
      linha.append(celula);
      elements.tabela.replaceChildren(linha);
      return;
    }

    const fragmento = document.createDocumentFragment();
    lista.forEach((registro) => {
      const linha = document.createElement('tr');
      linha.append(
        criarCelula(registro.nome),
        criarCelula(formatarData(registro.data)),
        criarCelula(`${registro.inicio} – ${registro.fim}`),
        criarCelula(formatarMinutos(Math.round(registro.horas * 60)), 'col-horas'),
        criarCelula(registro.motivo || '—')
      );

      const acoes = document.createElement('div');
      acoes.className = 'acoes-linha';
      acoes.append(
        criarBotaoAcao('Editar', 'btn-editar', registro.id),
        criarBotaoAcao('Excluir', 'btn-excluir', registro.id)
      );
      const celulaAcoes = document.createElement('td');
      celulaAcoes.append(acoes);
      linha.append(celulaAcoes);
      fragmento.append(linha);
    });
    elements.tabela.replaceChildren(fragmento);
  }

  function renderizarResumo() {
    const totais = new Map();
    registros.forEach((registro) => {
      const minutos = Math.round(registro.horas * 60);
      totais.set(registro.nome, (totais.get(registro.nome) || 0) + minutos);
    });

    if (totais.size === 0) {
      const vazio = document.createElement('p');
      vazio.className = 'vazio';
      vazio.textContent = 'Nenhum registro ainda.';
      elements.resumo.replaceChildren(vazio);
      return;
    }

    const fragmento = document.createDocumentFragment();
    [...totais.entries()].sort(([a], [b]) => collator.compare(a, b)).forEach(([nome, minutos]) => {
      const item = document.createElement('div');
      item.className = 'resumo-item';
      const nomeElemento = document.createElement('p');
      nomeElemento.className = 'nome';
      nomeElemento.textContent = nome;
      const horasElemento = document.createElement('p');
      horasElemento.className = 'horas';
      horasElemento.textContent = formatarMinutos(minutos);
      item.append(nomeElemento, horasElemento);
      fragmento.append(item);
    });
    elements.resumo.replaceChildren(fragmento);
  }

  function renderizar() {
    atualizarFiltros();
    const lista = obterFiltrados().sort((a, b) =>
      `${b.data}${b.inicio}`.localeCompare(`${a.data}${a.inicio}`)
    );
    renderizarTabela(lista);
    renderizarResumo();

    const totalMinutos = registros.reduce((soma, registro) => soma + Math.round(registro.horas * 60), 0);
    elements.total.textContent = formatarMinutos(totalMinutos);
    elements.exportar.disabled = registros.length === 0;
    elements.salvar.disabled = !armazenamentoDisponivel;
  }

  function limparFormulario() {
    elements.form.reset();
    elements.preview.textContent = '0h00';
    editandoId = null;
    elements.salvar.textContent = 'Registrar horas extras';
    elements.cancelar.hidden = true;
    limparErro();
  }

  function obterRegistroDoFormulario() {
    const nome = elements.nome.value.trim();
    const data = elements.data.value;
    const inicio = elements.inicio.value;
    const fim = elements.fim.value;
    const motivo = elements.motivo.value.trim();

    if (!nome || !data || !inicio || !fim) {
      mostrarErro('Preencha funcionário, data, início e fim antes de registrar.');
      return null;
    }
    if (inicio === fim) {
      mostrarErro('O horário de fim precisa ser diferente do início.');
      return null;
    }

    return { nome, data, inicio, fim, motivo, horas: calcularMinutos(inicio, fim) / 60 };
  }

  function salvarFormulario(evento) {
    evento.preventDefault();
    limparErro();
    if (!armazenamentoDisponivel) {
      mostrarErro('Não é possível salvar porque os dados existentes não puderam ser lidos.');
      return;
    }

    const dados = obterRegistroDoFormulario();
    if (!dados) return;

    let proximosRegistros;
    if (editandoId !== null) {
      proximosRegistros = registros.map((registro) =>
        registro.id === editandoId ? { ...registro, ...dados } : registro
      );
    } else {
      proximosRegistros = [...registros, { id: gerarId(), ...dados }];
    }

    if (persistir(proximosRegistros)) {
      limparFormulario();
      renderizar();
    }
  }

  function editarRegistro(id) {
    const registro = registros.find((item) => item.id === id);
    if (!registro) return;

    elements.nome.value = registro.nome;
    elements.data.value = registro.data;
    elements.inicio.value = registro.inicio;
    elements.fim.value = registro.fim;
    elements.motivo.value = registro.motivo;
    atualizarPreview();
    editandoId = id;
    elements.salvar.textContent = 'Salvar edição';
    elements.cancelar.hidden = false;
    limparErro();
    elements.cardFormulario.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function excluirRegistro(id) {
    const registro = registros.find((item) => item.id === id);
    if (!registro) return;

    const confirmar = window.confirm(`Excluir o registro de ${registro.nome} em ${formatarData(registro.data)}?`);
    if (!confirmar) return;

    const proximosRegistros = registros.filter((item) => item.id !== id);
    if (persistir(proximosRegistros)) {
      if (editandoId === id) limparFormulario();
      renderizar();
    }
  }

  function protegerFormulaCsv(valor) {
    const texto = String(valor ?? '');
    return /^[\s]*[=+@\-\t\r]/.test(texto) ? `'${texto}` : texto;
  }

  function exportarCsv() {
    const lista = obterFiltrados();
    if (lista.length === 0) {
      mostrarErro('Não há registros para exportar com este filtro.');
      return;
    }

    limparErro();
    const cabecalho = ['Funcionário', 'Data', 'Início', 'Fim', 'Horas extras', 'Motivo'];
    const linhas = lista.map((registro) => [
      registro.nome,
      formatarData(registro.data),
      registro.inicio,
      registro.fim,
      formatarMinutos(Math.round(registro.horas * 60)),
      registro.motivo
    ]);
    const csv = [cabecalho, ...linhas]
      .map((linha) => linha.map((campo) => `"${protegerFormulaCsv(campo).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');

    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'horas-extras.csv';
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  elements.inicio.addEventListener('input', atualizarPreview);
  elements.fim.addEventListener('input', atualizarPreview);
  elements.form.addEventListener('submit', salvarFormulario);
  elements.cancelar.addEventListener('click', limparFormulario);
  elements.filtroFuncionario.addEventListener('change', renderizar);
  elements.filtroMes.addEventListener('change', renderizar);
  elements.exportar.addEventListener('click', exportarCsv);

  elements.tabela.addEventListener('click', (evento) => {
    const botao = evento.target.closest('button[data-id]');
    if (!botao) return;
    if (botao.classList.contains('btn-excluir')) excluirRegistro(botao.dataset.id);
    if (botao.classList.contains('btn-editar')) editarRegistro(botao.dataset.id);
  });

  carregarRegistros();
  renderizar();
})();
