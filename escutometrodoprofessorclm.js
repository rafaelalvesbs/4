window.Router.register('escutometrodoprofessorclm', async () => {
    const db = window.db;
    const { collection, getDocs, query, where, doc, getDoc } = window.fsMethods;
    const auth = window.authMethods.getAuth();

    // --- VARIÁVEIS DE ESTADO ---
    let turmasProf = [];
    let alunosCache = [];
    let dadosEscutometroCache = {}; // { alunoId: segundosTotais }
    let filtroTurmaAtual = "todos";

    // --- FUNÇÕES DE AUXÍLIO ---
    const formatarSegundos = (total) => {
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const obterLimitesSemana = () => {
        const hoje = new Date();
        const dom = new Date(hoje);
        dom.setDate(hoje.getDate() - hoje.getDay());
        dom.setHours(0, 0, 0, 0);
        const sab = new Date(dom);
        sab.setDate(dom.getDate() + 6);
        sab.setHours(23, 59, 59, 999);
        return { inicio: dom, fim: sab };
    };

    // --- CARREGAMENTO DE DADOS ---
    window.carregarDadosProfessorEscutometro = async () => {
        const container = document.getElementById('escutometro-prof-lista');
        container.innerHTML = `
            <div class="p4f-loader-wrapper">
                <div class="p4f-loader-ring"></div>
                <p class="p4f-loader-text-modern">Calculando tempos de audição...</p>
            </div>`;

        try {
            const userAtual = auth.currentUser;
            const limites = obterLimitesSemana();
            
            // 1. Buscar Turmas do Professor
            const qTurmas = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
            const snapTurmas = await getDocs(qTurmas);
            turmasProf = snapTurmas.docs.map(d => ({ id: d.id, ...d.data() }));

            const senhasTurmas = turmasProf.map(t => t.senha);
            if (senhasTurmas.length === 0) {
                container.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8;">Você não possui turmas vinculadas.</p>';
                return;
            }

            // 2. Buscar Alunos dessas Turmas
            const qAlunos = query(collection(db, "usuarios"), where("turma", "in", senhasTurmas));
            const snapAlunos = await getDocs(qAlunos);
            alunosCache = snapAlunos.docs.map(d => ({ id: d.id, ...d.data() }));

            // 3. Buscar Métricas e Respostas de TODOS os alunos (sem limite de 30)
            const idsAlunos = alunosCache.map(a => a.id);
            dadosEscutometroCache = {};
            idsAlunos.forEach(id => dadosEscutometroCache[id] = 0);

            const gruposDeIds = [];
            for (let i = 0; i < idsAlunos.length; i += 30) {
                gruposDeIds.push(idsAlunos.slice(i, i + 30));
            }

            // Criamos uma lista de promessas para buscar todos os grupos ao mesmo tempo
            const promessasMetricas = gruposDeIds.map(grupo => getDocs(query(collection(db, "metricas_estudo"), where("alunoId", "in", grupo))));
            const promessasRespostas = gruposDeIds.map(grupo => getDocs(query(collection(db, "respostas_alunos"), where("alunoId", "in", grupo), where("tipo", "==", "auditiva"))));

            const todosSnapsMetricas = await Promise.all(promessasMetricas);
            const todosSnapsRespostas = await Promise.all(promessasRespostas);

            // Processa todas as métricas encontradas em todos os grupos
            todosSnapsMetricas.forEach(snap => {
                snap.forEach(d => {
                    const data = d.data();
                    if (data.dataInicioSemana === limites.inicio.getTime()) {
                        dadosEscutometroCache[data.alunoId] = (dadosEscutometroCache[data.alunoId] || 0) + (data.segundosOuvidos || 0);
                    }
                });
            });

            // Processa todas as métricas encontradas (Ajuste de margem de erro na data)
            const tempoInicioSemana = limites.inicio.getTime();
            
            todosSnapsMetricas.forEach(snap => {
                snap.forEach(d => {
                    const data = d.data();
                    // Usamos uma margem de 1 hora para evitar erros de fuso horário/milissegundos
                    if (Math.abs(data.dataInicioSemana - tempoInicioSemana) < 3600000) {
                        dadosEscutometroCache[data.alunoId] = (dadosEscutometroCache[data.alunoId] || 0) + (data.segundosOuvidos || 0);
                    }
                });
            });

            // Processa todas as respostas encontradas
            todosSnapsRespostas.forEach(snap => {
                snap.forEach(d => {
                    const data = d.data();
                    // Verifica se dataEntrega existe para não quebrar o loop
                    if (data.dataEntrega) {
                        const dataJS = data.dataEntrega.toDate ? data.dataEntrega.toDate() : new Date(data.dataEntrega.seconds * 1000);
                        if (dataJS >= limites.inicio && dataJS <= limites.fim) {
                            // Prioriza tempoAudio, se não houver usa tempoGasto
                            const campo = data.tempoAudio || data.tempoGasto || "00:00";
                            const partes = campo.split(':').reverse().map(n => parseInt(n) || 0);
                            const segs = (partes[0] || 0) + ((partes[1] || 0) * 60) + ((partes[2] || 0) * 3600);
                            dadosEscutometroCache[data.alunoId] = (dadosEscutometroCache[data.alunoId] || 0) + segs;
                        }
                    }
                });
            });

            window.renderizarFiltrosEscutometroProf();
            window.filtrarAlunosEscutometro();

        } catch (e) {
            console.error(e);
            container.innerHTML = '<p style="color:red; text-align:center; padding:20px;">Erro ao processar dados.</p>';
        }
    };

    window.renderizarFiltrosEscutometroProf = () => {
        const containerFiltro = document.getElementById('container-filtro-escutometro');
        if (!containerFiltro) return;

        containerFiltro.innerHTML = `
            <label class="label-sutil" style="margin:0;">Filtrar Turma:</label>
            <select id="filtro-escutometro-select" class="input-premium" style="width:200px; margin:0; height:32px; font-size:11px;" onchange="window.setFiltroEscutometro(this.value)">
                <option value="todos">TODAS AS TURMAS</option>
                ${turmasProf.map(t => {
                    const nome = (t.nomeCustomizado || t.nome || t.senha).toUpperCase();
                    return `<option value="${t.senha}" ${filtroTurmaAtual === t.senha ? 'selected' : ''}>${nome}</option>`;
                }).join('')}
            </select>
        `;
    };

    window.setFiltroEscutometro = (senha) => {
        filtroTurmaAtual = senha;
        window.paginaAtualEscutometro = 1; // Reseta para a primeira página ao filtrar
        window.filtrarAlunosEscutometro();
    };

    window.paginaAtualEscutometro = 1;
    window.filtrarAlunosEscutometro = () => {
        const container = document.getElementById('escutometro-prof-lista');
        const alunosFiltrados = alunosCache.filter(a => filtroTurmaAtual === "todos" || a.turma === filtroTurmaAtual);

        if (alunosFiltrados.length === 0) {
            container.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8;">Nenhum aluno encontrado.</p>';
            return;
        }

        // Ordenar por quem ouviu mais
        alunosFiltrados.sort((a, b) => (dadosEscutometroCache[b.id] || 0) - (dadosEscutometroCache[a.id] || 0));

        const itensPorPagina = 8;
        const totalPaginas = Math.ceil(alunosFiltrados.length / itensPorPagina);
        const inicio = (window.paginaAtualEscutometro - 1) * itensPorPagina;
        const itensPagina = alunosFiltrados.slice(inicio, inicio + itensPorPagina);

        let htmlLista = itensPagina.map(aluno => {
            const segundos = dadosEscutometroCache[aluno.id] || 0;
            const tempoFormatado = formatarSegundos(segundos);
            const corBorda = segundos > 0 ? '#10b981' : '#cbd5e1';
            
            // Busca o nome legível da turma no cache de turmasProf
            const turmaInfo = turmasProf.find(t => t.senha === aluno.turma);
            const nomeTurma = turmaInfo ? (turmaInfo.nomeCustomizado || turmaInfo.nome || aluno.turma).toUpperCase() : aluno.turma;

            return `
                <div class="card-premium-list" style="margin-bottom:10px; padding:0 15px; border-left:4px solid ${corBorda}; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 50px;">
                    <div style="flex: 2; display: flex; align-items: center; gap: 12px; overflow: hidden;">
                        <span style="font-size:9px; padding:3px 8px; background:#f1f5f9; color:#003058; border-radius:6px; font-weight:800; white-space:nowrap; border: 1px solid #e2e8f0;">${nomeTurma}</span>
                        <h4 style="margin:0; color:#003058; font-size:13px; font-weight: 800; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${aluno.nome || 'Sem Nome'}</h4>
                    </div>
                    <div style="flex: 1; text-align: right; display: flex; flex-direction: column; align-items: flex-end;">
                        <span style="font-size: 9px; color: #94a3b8; font-weight: 800; text-transform: uppercase;">Escutômetro Semanal</span>
                        <span style="font-size:14px; color:#003058; font-weight:900; font-variant-numeric: tabular-nums;">
                            <i class="fa-solid fa-headphones" style="font-size: 11px; margin-right: 4px; color: ${segundos > 0 ? '#10b981' : '#94a3b8'};"></i>
                            ${tempoFormatado}
                        </span>
                    </div>
                </div>`;
        }).join('');

        let htmlPaginacao = '';
        if (totalPaginas > 1) {
            htmlPaginacao = `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:20px; margin-bottom:20px;">
                <button onclick="if(window.paginaAtualEscutometro > 1) { window.paginaAtualEscutometro--; window.filtrarAlunosEscutometro(); }" 
                    style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                    <i class="fa-solid fa-chevron-left" style="color:#64748b;"></i>
                </button>`;
            
            const maxVisible = 10;
            let startPage = Math.max(1, window.paginaAtualEscutometro - Math.floor(maxVisible / 2));
            let endPage = startPage + maxVisible - 1;
            if (endPage > totalPaginas) { endPage = totalPaginas; startPage = Math.max(1, endPage - maxVisible + 1); }

            for (let i = startPage; i <= endPage; i++) {
                const ativa = i === window.paginaAtualEscutometro;
                htmlPaginacao += `<button onclick="window.paginaAtualEscutometro=${i}; window.filtrarAlunosEscutometro();" style="width:40px; height:40px; border-radius:10px; border:1px solid ${ativa ? '#003058' : '#e2e8f0'}; background:${ativa ? '#003058' : 'white'}; color:${ativa ? 'white' : '#64748b'}; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center;">${i}</button>`;
            }

            htmlPaginacao += `<button onclick="if(window.paginaAtualEscutometro < ${totalPaginas}) { window.paginaAtualEscutometro++; window.filtrarAlunosEscutometro(); }" 
                    style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                    <i class="fa-solid fa-chevron-right" style="color:#64748b;"></i>
                </button></div>`;
        }

        container.innerHTML = htmlLista + htmlPaginacao;
    };

    // Inicia o carregamento
    setTimeout(window.carregarDadosProfessorEscutometro, 500);

    return `
    <style>
        .escutometro-prof-container { width:100%; font-family:'Inter',sans-serif; padding:15px; box-sizing:border-box; }
        .input-premium { width:100%; padding:9px; border:1px solid #e2e8f0; border-radius:8px; font-size:13px; background:#f8fafc; margin-bottom:10px; font-family:inherit; }
        .label-sutil { font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; display:block; margin-bottom:3px; }
        
        .p4f-loader-wrapper { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 40vh; gap: 20px; }
        .p4f-loader-ring { width: 80px; height: 80px; border-radius: 50%; padding: 4px; background: conic-gradient(#003058 10%, #f1f5f9); -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: destination-out; mask-composite: exclude; animation: p4fSpinModern 1s linear infinite; }
        .p4f-loader-text-modern { color: #003058; font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: -0.5px; animation: p4fPulseText 1.8s ease-in-out infinite; }
        
        @keyframes p4fSpinModern { to { transform: rotate(360deg); } }
        @keyframes p4fPulseText { 0%, 100% { opacity: 1; } 50% { opacity: 0.6; } }

        .header-top { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 20px; border-bottom: 2px solid #f1f5f9; padding-bottom: 15px; }
        .info-semana { font-size: 11px; color: #64748b; background: #f1f5f9; padding: 4px 12px; border-radius: 20px; font-weight: 700; }
    </style>

    <div class="escutometro-prof-container">
        <div class="header-top">
            <div>
                <h1 style="color:#003058; font-weight:900; margin:0; font-size: 24px; letter-spacing: -1px;">ESCUTÔMETRO</h1>
            </div>
            <div class="info-semana">
                <i class="fa-solid fa-calendar-week"></i> SEMANA ATUAL
            </div>
        </div>

        <div id="container-filtro-escutometro" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 20px; padding: 0 5px;">
            </div>

        <div id="escutometro-prof-lista"></div>
    </div>`;
});