window.Router.register('acessosdoprofessorclm', async () => {
    const db = window.db;
    const { collection, getDocs, query, where } = window.fsMethods;
    const auth = window.authMethods.getAuth();

    // --- VARIÁVEIS DE ESTADO ---
    let turmasProf = [];
    let alunosCache = [];
    let filtroTurmaAtual = "todos";
    window.paginaAtualAcessos = 1;

    // --- FUNÇÕES DE AUXÍLIO ---
    const formatarTempoPermanencia = (segundos) => {
        if (!segundos) return "00:00:00";
        const h = Math.floor(segundos / 3600);
        const m = Math.floor((segundos % 3600) / 60);
        const s = segundos % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const formatarDataAcesso = (data) => {
        if (!data) return "Nunca acessou";
        // Converte Timestamp do Firebase para Objeto Date JS
        const d = data.toDate ? data.toDate() : new Date(data.seconds * 1000);
        return d.toLocaleString('pt-BR', { 
            day: '2-digit', 
            month: '2-digit', 
            year: '2-digit', 
            hour: '2-digit', 
            minute: '2-digit' 
        });
    };

    // --- CARREGAMENTO DE DADOS ---
    window.carregarDadosAcessosProf = async () => {
        const container = document.getElementById('acessos-prof-lista');
        container.innerHTML = `
            <div class="p4f-loader-wrapper">
                <div class="p4f-loader-ring"></div>
                <p class="p4f-loader-text-modern">Sincronizando registros de acesso...</p>
            </div>`;

        try {
            const userAtual = auth.currentUser;
            
            // 1. Buscar Turmas do Professor
            const qTurmas = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
            const snapTurmas = await getDocs(qTurmas);
            turmasProf = snapTurmas.docs.map(d => ({ id: d.id, ...d.data() }));

            const senhasTurmas = turmasProf.map(t => t.senha);
            if (senhasTurmas.length === 0) {
                container.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8;">Nenhuma turma vinculada para monitoramento.</p>';
                return;
            }

           // 2. Buscar TODOS os Alunos do Banco (Garante que ninguém fique de fora)
    const snapAlunos = await getDocs(collection(db, "usuarios"));
    const todosAlunos = snapAlunos.docs.map(d => ({ id: d.id, ...d.data() }));

    // 3. Filtrar apenas os que pertencem às turmas deste professor
    alunosCache = todosAlunos.filter(aluno => {
        const turmaAluno = (aluno.turma || aluno.codigoAcesso || "").toString().trim().toUpperCase();
        return senhasTurmas.some(senhaProf => senhaProf.toString().trim().toUpperCase() === turmaAluno);
    });

    window.renderizarFiltrosAcessosProf();
    window.filtrarAlunosAcessos();

        } catch (e) {
            console.error("Erro ao carregar acessos:", e);
            container.innerHTML = '<p style="color:red; text-align:center; padding:20px;">Erro ao carregar log de acessos.</p>';
        }
    };

    window.renderizarFiltrosAcessosProf = () => {
        const containerFiltro = document.getElementById('container-filtro-acessos');
        if (!containerFiltro) return;

        containerFiltro.innerHTML = `
            <label class="label-sutil" style="margin:0;">Filtrar Turma:</label>
            <select id="filtro-acessos-select" class="input-premium" style="width:200px; margin:0; height:32px; font-size:11px;" onchange="window.setFiltroAcessos(this.value)">
                <option value="todos">TODAS AS TURMAS</option>
                ${turmasProf.map(t => {
                    const nome = (t.nomeCustomizado || t.nome || t.senha).toUpperCase();
                    return `<option value="${t.senha}" ${filtroTurmaAtual === t.senha ? 'selected' : ''}>${nome}</option>`;
                }).join('')}
            </select>
        `;
    };

    window.setFiltroAcessos = (senha) => {
        filtroTurmaAtual = senha;
        window.paginaAtualAcessos = 1;
        window.filtrarAlunosAcessos();
    };
window.filtrarAlunosAcessos = () => {
        const container = document.getElementById('acessos-prof-lista');
        // Mostra TODOS os alunos da turma, independente de terem acessado ou não
        const alunosFiltrados = alunosCache.filter(a => filtroTurmaAtual === "todos" || a.turma === filtroTurmaAtual);

        if (alunosFiltrados.length === 0) {
            container.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8;">Nenhum aluno encontrado nesta turma.</p>';
            return;
        }

        // Ordenar: primeiro quem tem registro de acesso, depois por data
        alunosFiltrados.sort((a, b) => {
            if (!a.ultimoAcesso && b.ultimoAcesso) return 1;
            if (a.ultimoAcesso && !b.ultimoAcesso) return -1;
            const dataA = a.ultimoAcesso?.seconds || 0;
            const dataB = b.ultimoAcesso?.seconds || 0;
            return dataB - dataA;
        });

        const itensPorPagina = 9;
        const totalPaginas = Math.ceil(alunosFiltrados.length / itensPorPagina);
        const inicio = (window.paginaAtualAcessos - 1) * itensPorPagina;
        const itensPagina = alunosFiltrados.slice(inicio, inicio + itensPorPagina);

        let htmlLista = itensPagina.map(aluno => {
            const segundosPermanencia = aluno.tempoPermanenciaSegundos || 0;
            const tempoTotal = formatarTempoPermanencia(segundosPermanencia);
            
            // Lógica de Predominância de Dispositivo
            const m = aluno.acessosMobile || 0;
            const d = aluno.acessosDesktop || 0;
            let predominante = "Desktop";
            let iconeDisp = "fa-desktop";

            if (m > d) {
                predominante = "Mobile";
                iconeDisp = "fa-mobile-screen-button";
            } else if (m === d && m > 0) {
                predominante = "Híbrido";
                iconeDisp = "fa-right-left";
            } else if (m === 0 && d === 0) {
                predominante = "Sem dados";
                iconeDisp = "fa-circle-minus";
            }
            
            const turmaInfo = turmasProf.find(t => t.senha === aluno.turma);
            const nomeTurma = turmaInfo ? (turmaInfo.nomeCustomizado || turmaInfo.nome || aluno.turma).toUpperCase() : aluno.turma;

            return `
                <div class="card-premium-list" style="background:#fff; padding: 6px 12px; border-radius:12px; margin-bottom:10px; display:flex; align-items: center; justify-content: space-between; gap: 10px; border-left:5px solid #003058; box-shadow:0 2px 5px rgba(0,0,0,0.05); width: 100%; box-sizing: border-box; min-height: 45px;">
                    <div style="display: flex; align-items: center; gap: 10px; flex: 2; min-width: 0;">
                        <span style="font-size: 8px; background: #003058; color: #ffffff; padding: 3px 8px; border-radius: 4px; font-weight: 800; white-space: nowrap; flex-shrink: 0;">${nomeTurma}</span>
                        <h4 style="margin: 0; font-size: 13px; color: #003058; font-weight: 800; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1;">${aluno.nome || 'Sem Nome'}</h4>
                        <i class="fa-solid ${iconeDisp}" style="font-size: 14px; color: #94a3b8; flex-shrink: 0;" title="Uso predominante: ${predominante}"></i>
                    </div>

                    <div style="display: flex; align-items: center; gap: 12px; flex-shrink: 0; margin-left: auto;">
                        <div style="text-align: right; min-width: 100px;">
                            <span style="font-size: 8px; color: #94a3b8; font-weight: 800; text-transform: uppercase; display: block; line-height: 1; margin-bottom: 4px;">Último Acesso</span>
                            <span style="font-size: 11px; color: #1e293b; font-weight: 700;">${formatarDataAcesso(aluno.ultimoAcesso)}</span>
                        </div>
                    </div>
                </div>`;
        }).join('');

        let htmlPaginacao = '';
        if (totalPaginas > 1) {
            htmlPaginacao = `<div style="display:flex; justify-content:center; gap:8px; margin-top:20px; padding-bottom:20px;">
                <button onclick="if(window.paginaAtualAcessos > 1) { window.paginaAtualAcessos--; window.filtrarAlunosAcessos(); }" class="btn-pag-acessos"> < </button>
                ${Array.from({length: totalPaginas}, (_, i) => i + 1).map(i => `
                    <button onclick="window.paginaAtualAcessos=${i}; window.filtrarAlunosAcessos();" class="btn-pag-acessos ${i === window.paginaAtualAcessos ? 'active' : ''}">${i}</button>
                `).join('')}
                <button onclick="if(window.paginaAtualAcessos < ${totalPaginas}) { window.paginaAtualAcessos++; window.filtrarAlunosAcessos(); }" class="btn-pag-acessos"> > </button>
            </div>`;
        }

        container.innerHTML = htmlLista + htmlPaginacao;
    };

    // Inicia o carregamento
    setTimeout(window.carregarDadosAcessosProf, 500);

    return `
    <style>
        .acessos-prof-container { width:100%; font-family:'Inter',sans-serif; padding:15px; box-sizing:border-box; }
        .input-premium { width:100%; padding:9px; border:1px solid #e2e8f0; border-radius:8px; font-size:11px; background:#fff; font-family:inherit; outline:none; }
        .label-sutil { font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; display:block; margin-bottom:3px; }
        
        .p4f-loader-wrapper { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 40vh; gap: 20px; }
        .p4f-loader-ring { width: 60px; height: 60px; border-radius: 50%; padding: 4px; background: conic-gradient(#003058 10%, #f1f5f9); -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: destination-out; mask-composite: exclude; animation: p4fSpinModern 1s linear infinite; }
        
        @keyframes p4fSpinModern { to { transform: rotate(360deg); } }

        .btn-pag-acessos { width:32px; height:32px; border-radius:6px; border:1px solid #e2e8f0; background:#fff; cursor:pointer; color:#64748b; font-weight:700; font-size:11px; transition:0.2s; }
        .btn-pag-acessos.active { background:#003058; color:#fff; border-color:#003058; }
        
        .header-top-acessos { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 2px solid #f1f5f9; padding-bottom: 15px; }
        .status-tag { font-size: 10px; color: #003058; background: #e0f2fe; padding: 4px 10px; border-radius: 6px; font-weight: 800; }
    </style>

    <div class="header-prof">
            <h1 style="color: #003058; font-weight: 900; text-transform: uppercase; margin: 0; font-size: 2.2rem;">Acessos</h1>
        </div>

        <div id="container-filtro-acessos" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 20px;">
        </div>

        <div id="acessos-prof-lista"></div>
    </div>`;
});