window.Router.register('atividadesdoprofessordoclm', async () => {
    if (window.innerWidth < 1024) {
        return `
            <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 80vh; text-align: center; padding: 30px; font-family: 'Inter', sans-serif;">
                <div style="background: #fff1f2; width: 70px; height: 70px; border-radius: 20px; display: flex; align-items: center; justify-content: center; margin-bottom: 20px; border: 2px solid #e11d48;">
                    <i class="fa-solid fa-laptop" style="color:#e11d48; font-size: 1.8rem;"></i>
                </div>
                <h2 style="color: #0f172a; font-weight: 800; margin-bottom: 12px; letter-spacing: -0.5px;">Painel Desktop</h2>
                <p style="color: #64748b; max-width: 320px; line-height: 1.6; font-size: 0.95rem;">Acesse através de um computador para gerenciar o Banco de Atividades.</p>
                <button onclick="window.location.hash = '#home'" style="margin-top: 30px; padding: 14px 30px; background: #003058; color: white; border: none; border-radius: 12px; font-weight: 700; cursor: pointer;">Voltar ao Início</button>
            </div>
        `;
    }

    const db = window.db;
    const { collection, getDocs, addDoc, serverTimestamp, query, where, doc, getDoc } = window.fsMethods;
    const auth = window.authMethods.getAuth();
    const userLogado = auth.currentUser;

    let todasAtividades = [];
    window.paginaAtualBanco = 1;

    // --- FUNÇÃO ENVIAR ---
    window.enviarParaMeusAlunos = (id) => {
        const atv = todasAtividades.find(a => a.id === id);
        if (!atv) return;

        if (atv.tipo === 'escrita') {
            localStorage.setItem('p4f_import_escrita', JSON.stringify({
                titulo: atv.titulo,
                conteudo: atv.conteudo || atv.enunciado || '',
                imagemApoio: atv.imagemApoio || '',
                semestre: atv.semestre || atv.turma || '',
                origem: 'banco_atividades'
            }));
            window.location.hash = '#escritaprofessorclm';
            return;
        }

        if (atv.tipo === 'gramatica') {
            localStorage.setItem('p4f_import_gramatica', JSON.stringify({
                titulo: atv.titulo,
                tituloTextoContexto: atv.tituloTextoContexto || '',
                textoContexto: atv.textoContexto || '',
                fotoTextoContexto: atv.fotoTextoContexto || '',
                questoes: atv.questoes || [],
                semestre: atv.semestre || atv.turma || '',
                origem: 'banco_atividades'
            }));
            window.location.hash = '#gramaticaprofessorclm';
            return;
        }

        if (atv.tipo === 'oral') {
            localStorage.setItem('p4f_import_oral', JSON.stringify({
                titulo: atv.titulo,
                questoes: atv.questoes || [],
                semestre: atv.semestre || atv.turma || '',
                origem: 'banco_atividades'
            }));
            window.location.hash = '#oralprofessorclm';
            return;
        }

        if (atv.tipo === 'auditiva') {
            localStorage.setItem('p4f_import_auditiva', JSON.stringify({
                titulo: atv.titulo,
                questoes: atv.questoes || [],
                semestre: atv.semestre || atv.turma || '',
                origem: 'banco_atividades' // Marcação crucial
            }));
            window.location.hash = '#auditivaprofessorclm';
            return;
        }
    };
    // --- VISUALIZAÇÃO PREMIUM ---
    window.previewAtividadeBanco = (id) => {
        const atv = todasAtividades.find(a => a.id === id);
        if (!atv) return;

        const modal = document.getElementById('modal-premium-preview');
        const container = document.getElementById('premium-preview-container');
        let contentHtml = '';

        if (atv.tipo === 'escrita') {
            const prazoF = atv.prazo ? atv.prazo.split('-').reverse().join('/') : '--/--/--';
            contentHtml = `
                <div style="background: white; padding: 20px; border-radius: 16px; border: 1px solid #edf2f7; border-left: 6px solid #003058; text-align:left;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:15px;">
                        <div>
                            <span style="font-size:10px; background:#003058; color:white; padding:2px 8px; border-radius:4px; font-weight:800; text-transform:uppercase;">Visualização da Proposta</span>
                            <h2 style="color:#003058; font-size:1.4rem; margin:5px 0 0 0; font-weight:900;">${atv.titulo || 'SEM TÍTULO'}</h2>
                        </div>
                        <div style="text-align:right;">
                            <span style="font-size:11px; font-weight:800; color:#e67e22; display:block;">PRAZO DE ENTREGA</span>
                            <span style="font-size:14px; font-weight:700; color:#334155;">${prazoF}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:20px; margin-top:15px; align-items: flex-start; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 300px; font-size:15px; color:#475569; white-space:pre-line; line-height:1.6; max-height:400px; overflow-y:auto;">
                            ${(atv.conteudo || atv.enunciado || '').trim()}
                        </div>
                        ${atv.imagemApoio ? `<div style="flex: 0 0 200px; max-width: 200px;"><img src="${atv.imagemApoio}" style="width:100%; height:auto; border-radius:10px; border:1px solid #e2e8f0; display:block; box-shadow: 0 4px 6px rgba(0,0,0,0.05);"></div>` : ''}
                    </div>
                </div>`;
        } else if (atv.tipo === 'auditiva' || atv.tipo === 'oral') {
            contentHtml = (atv.questoes || []).map((q, i) => `
                <div style="background:#fff; border-radius:15px; padding:20px; margin-bottom:15px; border:1px solid #e2e8f0;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                        <span style="background:#003058; color:#fff; font-size:10px; font-weight:800; padding:4px 12px; border-radius:8px;">QUESTÃO ${i + 1}</span>
                        ${atv.tipo === 'auditiva' ? `<span style="background:#e0f2fe; color:#003058; font-size:10px; font-weight:900; padding:4px 10px; border-radius:6px; white-space:nowrap; border:1px solid #bae6fd;">GABARITO: ${q.correta || 'N/A'}</span>` : ''}
                    </div>
                    <p style="margin:0 0 15px 0; font-weight:600; color:#1e293b;">${q.enunciado}</p>
                    ${q.audioQuestao ? `<audio controls style="width:100%; height:35px;"><source src="${q.audioQuestao}"></audio>` : ''}
                </div>`).join('');
        } else {
             const temContexto = !!(atv.textoContexto || atv.fotoTextoContexto);
             contentHtml = `
                <div style="display: flex; gap: 25px; flex-wrap: wrap;">
                    ${temContexto ? `
                        <div style="flex: 0.8; min-width: 300px; background: #f8fafc; padding: 20px; border-radius: 15px; border: 1px solid #e2e8f0;">
                            ${atv.fotoTextoContexto ? `<img src="${atv.fotoTextoContexto}" style="width:100%; border-radius:10px; margin-bottom:15px;">` : ''}
                            <h3 style="color:#003058; margin-top:0;">${atv.tituloTextoContexto || 'Material de Apoio'}</h3>
                            <p style="font-size:14px; line-height:1.6; color:#475569; white-space: pre-wrap;">${atv.textoContexto || ''}</p>
                        </div>` : ''}
                    <div style="flex: 1.2; min-width: 350px;">
                        ${(atv.questoes || []).map((q, i) => `
                            <div style="background:#fff; border-radius:15px; padding:18px; margin-bottom:12px; border:1px solid #e2e8f0;">
                                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px; gap:10px;">
                                    <span style="font-weight:800; color:#003058; font-size:14px; flex: 1;">${i+1}. ${q.enunciado}</span>
                                    <span style="background:#e0f2fe; color:#003058; font-size:10px; font-weight:900; padding:4px 10px; border-radius:6px; white-space:nowrap; border:1px solid #bae6fd;">GABARITO: ${q.correta || 'N/A'}</span>
                                </div>
                                <div style="font-size:13px; color:#64748b; display:grid; gap:6px; padding-left:10px; border-left:2px solid #f1f5f9;">
                                    <span><b style="color:#003058">A)</b> ${q.opcoes?.A || ''}</span>
                                    <span><b style="color:#003058">B)</b> ${q.opcoes?.B || ''}</span>
                                    <span><b style="color:#003058">C)</b> ${q.opcoes?.C || ''}</span>
                                </div>
                            </div>`).join('')}
                    </div>
                </div>`;
        }

        container.innerHTML = `
            <div style="background:#003058; color:#fff; padding:20px 30px; display:flex; justify-content:space-between; align-items:center;">
                <h2 style="margin:0; font-size:18px; letter-spacing:-0.5px;">${atv.titulo.toUpperCase()}</h2>
                <button onclick="document.getElementById('modal-premium-preview').style.display='none'" style="background:rgba(255,255,255,0.1); border:none; color:#fff; width:35px; height:35px; border-radius:50%; cursor:pointer; font-size:18px; display:flex; align-items:center; justify-content:center;"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div style="padding:25px; overflow-y:auto; max-height:75vh; background:#fcfdfe;">${contentHtml}</div>
        `;
        modal.style.display = 'flex';
    };

    // --- RECARREGA TÍTULOS DINAMICAMENTE ---
    window.atualizarFiltroTitulosBanco = () => {
        const fProf = document.getElementById('filtro-banco-prof').value;
        const fSemestre = document.getElementById('filtro-banco-semestre').value;
        const fTipo = document.getElementById('filtro-banco-tipo').value;
        const sTit = document.getElementById('filtro-banco-titulo');

        const filtradasParaTitulos = todasAtividades.filter(atv => {
            const pId = atv.professorId || atv.professorResponsavelId;
            return (fProf === 'todos' || pId === fProf) &&
                   (fSemestre === 'todos' || atv.semestre === fSemestre || atv.turma === fSemestre) &&
                   (fTipo === 'todos' || atv.tipo === fTipo);
        });

        const titulosUnicos = [...new Set(filtradasParaTitulos.map(a => a.titulo))].sort();
        const valorAtual = sTit.value;

        sTit.innerHTML = '<option value="todos">TODOS</option>';
        titulosUnicos.forEach(t => {
            sTit.innerHTML += `<option value="${t}" ${t === valorAtual ? 'selected' : ''}>${t.toUpperCase()}</option>`;
        });
    };

    // --- RENDERIZAÇÃO DA LISTA ---
    window.renderizarBancoAtividades = () => {
        const containerDados = document.getElementById('lista-banco-dados');
        if (!containerDados) return;

        const fProf = document.getElementById('filtro-banco-prof').value;
        const fSemestre = document.getElementById('filtro-banco-semestre').value;
        const fTipo = document.getElementById('filtro-banco-tipo').value;
        const fTitulo = document.getElementById('filtro-banco-titulo').value;

        const filtradas = todasAtividades.filter(atv => {
            const pId = atv.professorId || atv.professorResponsavelId;
            return (fProf === 'todos' || pId === fProf) &&
                   (fSemestre === 'todos' || atv.semestre === fSemestre || atv.turma === fSemestre) &&
                   (fTipo === 'todos' || atv.tipo === fTipo) &&
                   (fTitulo === 'todos' || atv.titulo === fTitulo);
        });

        if (filtradas.length === 0) {
            containerDados.innerHTML = `
                <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:80px 20px; text-align:center; animation: p4fFadeIn 0.5s ease;">
                    <div style="width:140px; height:140px; background:#f1f5f9; border-radius:50%; display:flex; align-items:center; justify-content:center; margin-bottom:25px; position:relative;">
                        <i class="fa-solid fa-box-open" style="font-size:60px; color:#cbd5e1;"></i>
                        <div style="position:absolute; bottom:15px; right:15px; width:40px; height:40px; background:#fff; border-radius:50%; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 6px rgba(0,0,0,0.1);">
                            <i class="fa-solid fa-magnifying-glass" style="font-size:18px; color:#003058;"></i>
                        </div>
                    </div>
                    <h2 style="color:#003058; font-weight:900; font-size:22px; margin:0 0 10px 0;">Nenhuma atividade encontrada</h2>
                    <p style="color:#94a3b8; font-size:14px; max-width:350px; line-height:1.6; margin:0 auto;">
                        Não conseguimos localizar atividades com os filtros selecionados. Tente ajustar sua busca ou limpar os filtros.
                    </p>
                </div>`;
            return;
        }

        const itensPorPagina = 8;
        const totalPaginas = Math.ceil(filtradas.length / itensPorPagina);
        const inicio = (window.paginaAtualBanco - 1) * itensPorPagina;
        const itensPagina = filtradas.slice(inicio, inicio + itensPorPagina);

        containerDados.innerHTML = itensPagina.map(atv => `
            <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #003058; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 50px; box-sizing: border-box;">
                <div style="flex: 1.2; overflow: hidden; display: flex; align-items: center;">
                    <span style="font-size:12px; color:#003058; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${atv.nomeProfessor}</span>
                </div>
                <div style="flex: 0.8; text-align: center;">
                    <span style="color: #003058; font-size: 10px; font-weight: 800; background: #f1f5f9; padding: 2px 8px; border-radius: 4px; white-space:nowrap;">${atv.semestre || atv.turma}</span>
                </div>
                <div style="flex: 0.8; text-align: center;">
                    <span style="color: #64748b; font-size: 9px; font-weight: 700; text-transform: uppercase; border: 1px solid #e2e8f0; padding: 2px 6px; border-radius: 4px;">${atv.tipo}</span>
                </div>
                <div style="flex: 2; padding-left: 15px; overflow: hidden;">
                    <h3 style="margin:0; color:#003058; font-size:13px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${atv.titulo}</h3>
                </div>
                <div style="flex: 1; display: flex; justify-content: flex-end; align-items: center; gap: 8px;">
                    <button onclick="window.previewAtividadeBanco('${atv.id}')" style="background:#f1f5f9; color:#003058; border:none; border-radius:6px; width:34px; height:34px; cursor:pointer;"><i class="fa-solid fa-eye"></i></button>
                    <button onclick="window.enviarParaMeusAlunos('${atv.id}')" style="font-size:10px; padding:6px 14px; background:#003058; color:white; border-radius:6px; font-weight:800; border:none; cursor:pointer;">ENVIAR</button>
                </div>
            </div>`).join('') + renderPaginacaoBanco(totalPaginas);
    };

    const renderPaginacaoBanco = (total) => {
        if (total <= 1) return '';
        let html = `<div style="display:flex; justify-content:center; gap:8px; margin-top:25px;">`;
        for (let i = 1; i <= total; i++) {
            const ativa = i === window.paginaAtualBanco;
            html += `<button onclick="window.paginaAtualBanco=${i}; window.renderizarBancoAtividades()" style="width:36px; height:36px; border-radius:8px; border:1px solid ${ativa ? '#003058' : '#e2e8f0'}; background:${ativa ? '#003058' : '#fff'}; color:${ativa ? '#fff' : '#64748b'}; font-weight:700; cursor:pointer;">${i}</button>`;
        }
        return html + `</div>`;
    };

    const carregarBanco = async () => {
        try {
            const snapUsers = await getDocs(query(collection(db, "usuarios"), where("perfil", "==", "Professor")));
            const profsMap = {};
            const todosOsProfessores = [];
            
            snapUsers.forEach(d => { 
                const data = d.data();
                const nomeProf = data.nome || "Professor";
                profsMap[d.id] = nomeProf;
                todosOsProfessores.push({ id: d.id, nome: nomeProf });
            });

            const snapAtv = await getDocs(collection(db, "atividades_enviadas"));
            
            todasAtividades = snapAtv.docs.map(d => {
                const da = d.data();
                const pId = da.professorId || da.professorResponsavelId;
                return { id: d.id, ...da, nomeProfessor: profsMap[pId] || "Professor" };
            }).sort((a,b) => (b.dataEnvio?.seconds || 0) - (a.dataEnvio?.seconds || 0));

            const sProf = document.getElementById('filtro-banco-prof');
            if (sProf) {
                todosOsProfessores.sort((a, b) => a.nome.localeCompare(b.nome));
                sProf.innerHTML = '<option value="todos">TODOS</option>';
                todosOsProfessores.forEach(p => { 
                    sProf.innerHTML += `<option value="${p.id}">${p.nome.toUpperCase()}</option>`; 
                });
            }

            window.atualizarFiltroTitulosBanco();
            window.renderizarBancoAtividades();
        } catch (e) { 
            console.error(e);
            const containerDados = document.getElementById('lista-banco-dados');
            if(containerDados) containerDados.innerHTML = '<p style="text-align:center; padding:20px; color:red;">Erro ao carregar dados.</p>';
        }
    };

    setTimeout(carregarBanco, 100);

    return `
    <style>
        @keyframes p4fSpinModern { to { transform: rotate(360deg); } }
        @keyframes p4fPulseGlow { 0%, 100% { opacity: 0.4; transform: scale(1); } 50% { opacity: 0.8; transform: scale(1.05); } }
        @keyframes p4fPulseText { 0%, 100% { opacity: 1; transform: translateY(0); } 50% { opacity: 0.7; transform: translateY(3px); } }
        @keyframes p4fFadeIn { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }

        .p4f-loader-wrapper { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 50vh; width: 100%; gap: 30px; }
        .p4f-loader-ring { 
            width: 120px; height: 120px; border-radius: 50%; padding: 6px; 
            background: conic-gradient(#003058 10%, #f1f5f9); 
            -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
            -webkit-mask-composite: destination-out; mask-composite: exclude;
            animation: p4fSpinModern 1s linear infinite; position: relative;
        }
        .p4f-loader-ring::after { content: ""; position: absolute; inset: -10px; background: inherit; border-radius: inherit; filter: blur(15px); opacity: 0.4; animation: p4fPulseGlow 1.8s ease-in-out infinite; }
        .p4f-loader-text-modern { color: #003058; font-size: 18px; font-weight: 800; letter-spacing: -1px; text-transform: uppercase; animation: p4fPulseText 1.8s ease-in-out infinite; }
        .label-sutil { font-size: 9px; font-weight: 800; color: #94a3b8; text-transform: uppercase; }
        .input-premium { padding: 8px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; font-family: inherit; }
    </style>

    <div class="gramatica-container">
        <div id="modal-premium-preview" style="position:fixed; inset:0; background:rgba(0,15,30,0.6); backdrop-filter:blur(8px); display:none; justify-content:center; align-items:center; z-index:99999; padding:20px;">
            <div id="premium-preview-container" style="background:#fff; width:100%; max-width:1000px; border-radius:24px; overflow:hidden; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25); position:relative; animation: modalIn 0.3s ease-out;"></div>
        </div>

        <div style="margin-bottom: 25px; padding-top: 10px;">
            <h1 style="color:#003058; font-weight:800; margin:0; font-size: 24px;">BANCO DE ATIVIDADES</h1>
        </div>

        <div id="container-filtro-banco" style="display: flex; justify-content: flex-end; align-items: center; gap: 10px; margin-bottom: 20px;">
            <label class="label-sutil">Professor:</label>
            <select id="filtro-banco-prof" class="input-premium" style="width:140px; margin:0; height:32px; font-size:11px;" onchange="window.paginaAtualBanco=1; window.atualizarFiltroTitulosBanco(); window.renderizarBancoAtividades()">
                <option value="todos">CARREGANDO...</option>
            </select>
            <label class="label-sutil">Semestre:</label>
            <select id="filtro-banco-semestre" class="input-premium" style="width:120px; margin:0; height:32px; font-size:11px;" onchange="window.paginaAtualBanco=1; window.atualizarFiltroTitulosBanco(); window.renderizarBancoAtividades()">
                <option value="todos">TODOS</option>
                <option value="1º Semestre">1º SEMESTRE</option>
                <option value="2º Semestre">2º SEMESTRE</option>
            </select>
            <label class="label-sutil">Tipo:</label>
            <select id="filtro-banco-tipo" class="input-premium" style="width:110px; margin:0; height:32px; font-size:11px;" onchange="window.paginaAtualBanco=1; window.atualizarFiltroTitulosBanco(); window.renderizarBancoAtividades()">
                <option value="todos">TODOS</option>
                <option value="gramatica">GRAMÁTICA</option>
                <option value="auditiva">AUDITIVA</option>
                <option value="oral">ORAL</option>
                <option value="escrita">ESCRITA</option>
            </select>
            <label class="label-sutil">Título:</label>
            <select id="filtro-banco-titulo" class="input-premium" style="width:150px; margin:0; height:32px; font-size:11px;" onchange="window.paginaAtualBanco=1; window.renderizarBancoAtividades()">
                <option value="todos">TODOS</option>
            </select>
        </div>

        <div id="lista-banco-dados">
            <div class="p4f-loader-wrapper">
                <div class="p4f-loader-ring"></div>
                <p class="p4f-loader-text-modern">Buscando atividades...</p>
            </div>
        </div>
    </div>`;
});