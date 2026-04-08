window.Router.register('turmaclm', async () => {
    const db = window.db;
    const { collection, getDocs, doc, query, where, getDoc, onSnapshot } = window.fsMethods;
    const auth = window.authMethods.getAuth();

    // --- VARIÁVEIS DE ESTADO ---
    let todosAlunos = [];
    let codigoTurmaDoAluno = "";
    window.paginaAtualColegas = 1; 
    const itensPorPagina = window.innerWidth <= 768 ? 8 : 11;

    // --- FUNÇÕES DE NAVEGAÇÃO ---
    window.irParaPaginaColegas = (p) => {
        window.paginaAtualColegas = p;
        window.renderizarPaginaColegas();
    };

    window.navegarPaginasColegas = (dir) => {
        const totalPaginas = Math.ceil(todosAlunos.length / itensPorPagina);
        const novaPagina = window.paginaAtualColegas + dir;
        if (novaPagina >= 1 && novaPagina <= totalPaginas) {
            window.paginaAtualColegas = novaPagina;
            window.renderizarPaginaColegas();
        }
    };

    // --- RENDERIZAÇÃO DA LISTA ---
    window.renderizarPaginaColegas = () => {
        const container = document.getElementById('lista-colegas-container');
        if (!container) return;

        const totalPaginas = Math.ceil(todosAlunos.length / itensPorPagina);
        if (window.paginaAtualColegas > totalPaginas && totalPaginas > 0) window.paginaAtualColegas = totalPaginas;

        const inicio = (window.paginaAtualColegas - 1) * itensPorPagina;
        const itensPagina = todosAlunos.slice(inicio, inicio + itensPorPagina);

        if (todosAlunos.length === 0) {
            container.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8;">Nenhum colega encontrado.</p>';
            return;
        }

        let htmlLista = itensPagina.map(aluno => {
            const eVoce = aluno.id === auth.currentUser.uid;
            const iniciais = aluno.nome 
                ? aluno.nome.split(' ').filter(part => part.trim().length > 0).map(n => n[0]).join('').substring(0, 2).toUpperCase() 
                : '?';

            // VISUAL ORIGINAL COM ALTURA SINCRONIZADA (min-height: 45px)
            return `
                <div class="card-colega-item" style="margin-bottom:6px; padding: 6px 15px; background: ${eVoce ? '#f0f7ff' : '#fff'}; border-radius: 12px; border: 1px solid ${eVoce ? '#004aad20' : '#f1f5f9'}; display: flex; justify-content: space-between; align-items: center; min-height: 45px; box-sizing: border-box;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div style="width: 32px; height: 32px; background: #003058; color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.8rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05); flex-shrink: 0;">
                            ${iniciais}
                        </div>
                        <div style="display: flex; flex-direction: column;">
                            <strong style="color: #003058; font-size: 0.9rem; line-height: 1.1;">${aluno.nome}</strong>
                            ${eVoce ? '<span style="color:#004aad; font-size:0.6rem; font-weight:800; letter-spacing:0.5px;">VOCÊ</span>' : ''}
                        </div>
                    </div>
                    <div style="display: flex; align-items: center;">
                        <i class="fa-solid fa-graduation-cap" style="color: ${eVoce ? '#004aad' : '#e2e8f0'}; font-size: 0.9rem;"></i>
                    </div>
                </div>`;
        }).join('');

        // Paginação Estilo Escutômetro (Fixa no rodapé do container)
        let htmlPaginacao = '';
        if (totalPaginas > 1) {
            htmlPaginacao = `<div style="display:flex; justify-content:center; align-items:center; gap:8px; flex-wrap: wrap; position: sticky; bottom: 0; background: #f8fafc; padding: 15px 0; border-top: 1px solid #f1f5f9; margin-top: auto; z-index: 10;">
                <button onclick="window.navegarPaginasColegas(-1)" 
                    style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center; ${window.paginaAtualColegas === 1 ? 'opacity:0.3; cursor:not-allowed;' : ''}">
                    <i class="fa-solid fa-chevron-left" style="color:#64748b;"></i>
                </button>`;
            
            const maxVisible = window.innerWidth <= 768 ? 5 : 10;
            let startPage = Math.max(1, window.paginaAtualColegas - Math.floor(maxVisible / 2));
            let endPage = startPage + maxVisible - 1;
            
            if (endPage > totalPaginas) { 
                endPage = totalPaginas; 
                startPage = Math.max(1, endPage - maxVisible + 1); 
            }

            for (let i = startPage; i <= endPage; i++) {
                const ativa = i === window.paginaAtualColegas;
                htmlPaginacao += `
                    <button onclick="window.irParaPaginaColegas(${i})" 
                        style="width:40px; height:40px; border-radius:10px; border:1px solid ${ativa ? '#003058' : '#e2e8f0'}; background:${ativa ? '#003058' : 'white'}; color:${ativa ? 'white' : '#64748b'}; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                        ${i}
                    </button>`;
            }

            htmlPaginacao += `
                <button onclick="window.navegarPaginasColegas(1)" 
                    style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center; ${window.paginaAtualColegas === totalPaginas ? 'opacity:0.3; cursor:not-allowed;' : ''}">
                    <i class="fa-solid fa-chevron-right" style="color:#64748b;"></i>
                </button>
            </div>`;
        }

        container.innerHTML = htmlLista + htmlPaginacao;
    };

    // --- CARREGAMENTO DE DADOS ---
    const buscarDadosTurma = async () => {
        try {
            const userRef = auth.currentUser;
            if (!userRef) return;

            const alunoDoc = await getDoc(doc(db, "usuarios", userRef.uid));
            if (!alunoDoc.exists()) return;
            
            const dadosAluno = alunoDoc.data();
            codigoTurmaDoAluno = (dadosAluno.turma || dadosAluno.codigoAcesso || "").toString().trim(); 

            if (!codigoTurmaDoAluno) {
                const container = document.getElementById('lista-colegas-container');
                if(container) container.innerHTML = '<p style="text-align:center; color:#94a3b8; padding:40px;">Você não possui turma vinculada.</p>';
                return;
            }

            const qColegas = query(
                collection(db, "usuarios"),
                where("perfil", "==", "Aluno"),
                where("status", "==", "aprovado")
            );

            onSnapshot(qColegas, (snapshot) => {
                todosAlunos = [];
                snapshot.forEach(docSnap => {
                    const d = docSnap.data();
                    const vAlu = (d.turma || d.codigoAcesso || "").toString().trim();
                    if (vAlu === codigoTurmaDoAluno) {
                        todosAlunos.push({ id: docSnap.id, ...d });
                    }
                });

                todosAlunos.sort((a, b) => {
                    if (a.id === userRef.uid) return -1;
                    if (b.id === userRef.uid) return 1;
                    return (a.nome || "").localeCompare(b.nome || "");
                });

                window.renderizarPaginaColegas();
            });

        } catch (error) {
            console.error("Erro:", error);
        }
    };

    setTimeout(buscarDadosTurma, 300);

    return `
    <style>
        .colegas-container { width:100%; font-family:'Inter',sans-serif; padding:15px; box-sizing:border-box; }
        .header-top { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 12px; border-bottom: 2px solid #f1f5f9; padding-bottom: 12px; }
        .info-turma-tag { font-size: 11px; color: #004aad; background: rgba(0, 74, 173, 0.1); padding: 4px 12px; border-radius: 20px; font-weight: 700; text-transform: uppercase; }
        .p4f-loader-wrapper { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 30vh; gap: 15px; }
        .p4f-loader-ring { width: 40px; height: 40px; border-radius: 50%; border: 3px solid #f1f5f9; border-top-color: #003058; animation: p4fSpin 1s linear infinite; }
        @keyframes p4fSpin { to { transform: rotate(360deg); } }
    </style>

    <div class="colegas-container">
        <div class="header-top">
            <div>
                <h1 style="color:#003058; font-weight:900; margin:0; font-size: 24px; letter-spacing: -1px;">COLEGAS</h1>
            </div>
            <div class="info-turma-tag">
                <i class="fa-solid fa-users"></i> MINHA CLASSE
            </div>
        </div>

        <div id="lista-colegas-container" style="display: flex; flex-direction: column; height: ${window.innerWidth <= 768 ? '520px' : '620px'}; position: relative;">
            <div class="p4f-loader-wrapper">
                <div class="p4f-loader-ring"></div>
                <p style="font-size: 12px; color: #003058; font-weight: 700;">Localizando colegas...</p>
            </div>
        </div>
    </div>`;
});