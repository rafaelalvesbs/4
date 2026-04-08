window.Router.register('gramaticaprofessorclm', async () => {
    // Se o professor ATUALIZAR a página (F5), limpamos a importação do banco
    if (performance.navigation.type === performance.navigation.TYPE_RELOAD) {
        localStorage.removeItem('p4f_import_gramatica');
    }
    // BLOQUEIO MOBILE
    if (window.innerWidth < 1024) {
        return `
            <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 80vh; text-align: center; padding: 30px; font-family: 'Inter', sans-serif;">
                <div style="background: #fff1f2; width: 70px; height: 70px; border-radius: 20px; display: flex; align-items: center; justify-content: center; margin-bottom: 20px; border: 2px solid #e11d48;">
                    <i class="fa-solid fa-laptop" style="color:#e11d48; font-size: 1.8rem;"></i>
                </div>
                <h2 style="color: #0f172a; font-weight: 800; margin-bottom: 12px; letter-spacing: -0.5px;">Painel Exclusivo para Desktop</h2>
                <p style="color: #64748b; max-width: 320px; line-height: 1.6; font-size: 0.95rem;">
                    A criação de atividades de <strong>Gramática</strong> requer uma tela maior para melhor organização dos campos e visualização. Por favor, acesse através de um computador.
                </p>
                <button onclick="window.location.hash = '#home'" style="margin-top: 30px; padding: 14px 30px; background: #003058; color: white; border: none; border-radius: 12px; font-weight: 700; cursor: pointer; transition: 0.2s;">
                    Voltar ao Início
                </button>
            </div>
        `;
    }

    const db = window.db;
    const { collection, getDocs, addDoc, serverTimestamp, query, where, doc, deleteDoc, updateDoc, getDoc } = window.fsMethods;

    // --- VARIÁVEIS DE ESTADO ---
    let enviadasCache = [];
    let recebidasCache = []; 
    let pendentesCache = []; // Adicionada para suportar a paginação de pendentes
    let abasCarregadas = { enviadas: false, recebidas: false };
    let idEditandoGram = null; 
    let timeoutAutoSave = null;

    // --- SISTEMA DE ALERTAS ---
    window.showAlertGram = (titulo, mensagem, tipo = 'info') => {
        const modal = document.getElementById('modal-alert-gram');
        const titleEl = document.getElementById('alert-title-gram');
        const msgEl = document.getElementById('alert-msg-gram');
        const iconEl = document.getElementById('alert-icon-gram');
        titleEl.innerText = titulo;
        msgEl.innerHTML = mensagem;
        iconEl.innerHTML = tipo === 'error' ? '<i class="fa-solid fa-circle-xmark" style="color:#ef4444; font-size:40px;"></i>' : '<i class="fa-solid fa-circle-check" style="color:#003058; font-size:40px;"></i>';
        modal.style.display = 'flex';
    };

    window.closeAlertGram = () => { document.getElementById('modal-alert-gram').style.display = 'none'; };

    window.mostrarToastSucesso = (mensagem) => {
        const toast = document.createElement('div');
        toast.className = 'toast-sucesso';
        toast.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${mensagem}`;
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.5s ease-in reverse';
            setTimeout(() => toast.remove(), 500);
        }, 3000);
    };

    window.showConfirmGram = (titulo, mensagem, onConfirm) => {
        const modal = document.getElementById('modal-confirm-gram');
        document.getElementById('confirm-title-gram').innerText = titulo;
        document.getElementById('confirm-msg-gram').innerText = mensagem;
        modal.style.display = 'flex';
        window.pendingConfirmAction = async () => { 
            await onConfirm(); 
            modal.style.display = 'none'; 
        };
    };

    // --- AUTO SAVE ---
    window.triggerAutoSave = () => {
        // 1. Salvamento Local (Persistência ao sair da página)
        const rascunho = {
            titulo: document.getElementById('titulo-gram')?.value || "",
            prazo: document.getElementById('prazo-gram')?.value || "",
            explicacao: document.getElementById('explicacao-atv-gram')?.value || "",
            tituloContexto: document.getElementById('titulo-contexto-gram')?.value || "",
            textoContexto: document.getElementById('texto-contexto-gram')?.value || "",
            semestreAtivo: document.querySelector('.btn-turma-pill.active')?.dataset.nome || "",
            questoes: []
        };

        for (let i = 1; i <= 10; i++) {
            rascunho.questoes.push({
                enunciado: document.getElementById(`enunc-gram-${i}`)?.value || "",
                optA: document.getElementById(`opt-a-${i}`)?.value || "",
                optB: document.getElementById(`opt-b-${i}`)?.value || "",
                optC: document.getElementById(`opt-c-${i}`)?.value || "",
                correta: document.getElementById(`correct-${i}`)?.value || "A"
            });
        }
        localStorage.setItem('p4f_rascunho_gramatica', JSON.stringify(rascunho));

        // 2. Salvamento no Firebase (Apenas se já estiver editando uma atividade existente)
        if (!idEditandoGram) return;
        clearTimeout(timeoutAutoSave);
        const statusElement = document.getElementById('save-status');
        if(statusElement) statusElement.innerText = "Alterações pendentes...";
        timeoutAutoSave = setTimeout(async () => {
            await window.enviarAtividadeGramatica(true);
            if(statusElement) { statusElement.innerText = "Salvo!"; setTimeout(() => { statusElement.innerText = ""; }, 2000); }
        }, 2000);
    };

    // --- NAVEGAÇÃO ---
    window.switchMainTabGram = (tab) => {
        document.querySelectorAll('.main-tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-pane-gram').forEach(pane => pane.style.display = 'none');
        document.getElementById(`tab-btn-${tab}`).classList.add('active');
        document.getElementById(`pane-${tab}`).style.display = 'block';

        if(tab === 'enviadas') { 
            window.paginaAtualEnviadas = 1; 
            if (!abasCarregadas.enviadas) {
                window.carregarAtividadesEnviadasGram();
                abasCarregadas.enviadas = true;
            }
        }
        if(tab === 'recebidas') { 
            window.paginaAtualRecebidas = 1; 
            // Forçamos o carregamento sempre que entrar na aba para garantir que o container não fique em branco
            window.carregarRecebidasGram();
            abasCarregadas.recebidas = true;
        }
        if(tab === 'pendentes') {
            window.carregarAlunosPendentesGram();
        }
        if(tab !== 'criar') {
            idEditandoGram = null;
            const btnPub = document.querySelector('.btn-publish-gram');
            if(btnPub) btnPub.innerText = "OK";
        }
        if(tab !== 'recebidas') {
            // Apenas paramos o listener para economizar recursos, sem apagar o HTML bruscamente
            if (window.unsubscribeRecebidasGram) {
                window.unsubscribeRecebidasGram();
                window.unsubscribeRecebidasGram = null;
            }
        }
    };

    window.switchQuestaoGram = (target) => {
        document.querySelectorAll('.g-btn-pill').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.g-content-box').forEach(c => c.style.display = 'none');
        document.getElementById(`btn-gram-${target}`).classList.add('active');
        document.getElementById(`content-gram-${target}`).style.display = 'block';
    };

    // --- IMAGENS ---
   // Cache temporário para arquivos de imagem antes do upload final
    let gramImagesFiles = {};

    const uploadImageGram = async (file, path) => {
        const { ref, uploadBytes, getDownloadURL } = window.storageMethods;
        const storageRef = ref(window.storage, path);
        const snapshot = await uploadBytes(storageRef, file);
        return await getDownloadURL(snapshot.ref);
    };

    window.handleGrammarImage = async (input, qNum) => {
        if (input.files && input.files[0]) {
            const file = input.files[0];
            const reader = new FileReader();
            reader.onload = (e) => {
                document.getElementById(`img-prev-gram-${qNum}`).src = e.target.result;
                document.getElementById(`img-wrapper-gram-${qNum}`).style.display = 'block';
                gramImagesFiles[qNum] = file; 
                window.triggerAutoSave();
            };
            reader.readAsDataURL(file);
            input.value = "";
        }
    };

    window.removerFotoGram = (qNum, shouldSave = true) => {
        document.getElementById(`img-wrapper-gram-${qNum}`).style.display = 'none';
        document.getElementById(`img-prev-gram-${qNum}`).src = "";
        if(shouldSave) window.triggerAutoSave();
    };

    // --- CARREGAMENTO ENVIADAS ---
    window.paginaAtualEnviadas = 1;
    window.carregarAtividadesEnviadasGram = async () => {
        const containerBase = document.getElementById('lista-enviadas-content');
        
        if (!document.getElementById('filtro-enviadas-turma')) {
            containerBase.innerHTML = `
                <div id="container-filtro-enviadas" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 0px; padding: 0 15px; margin-top: -12px;">
                    <label class="label-sutil" style="margin:0;">Filtrar semestre:</label>
                    <select id="filtro-enviadas-turma" class="input-premium" style="width:220px; margin:0; height:32px; font-size:11px;" onchange="window.paginaAtualEnviadas = 1; window.carregarAtividadesEnviadasGram()">
                        <option value="todos">TODOS OS SEMESTRES</option>
                    </select>
                </div>
                <div id="lista-enviadas-dados"></div>`;
        }

        const containerDados = document.getElementById('lista-enviadas-dados');
        const filtroTurma = document.getElementById('filtro-enviadas-turma');

        containerDados.innerHTML = `
            <div class="p4f-loader-wrapper">
                <div class="p4f-loader-ring"></div>
                <p class="p4f-loader-text-modern">Buscando atividades...</p>
            </div>
        `;

        try {
            const auth = window.authMethods.getAuth();
            const q = query(
                collection(db, "atividades_enviadas"), 
                where("tipo", "==", "gramatica"),
                where("professorId", "==", auth.currentUser.uid)
            );
            
            const snap = await getDocs(q);
            let todasEnviadas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            todasEnviadas.sort((a,b) => (b.dataEnvio?.seconds || 0) - (a.dataEnvio?.seconds || 0));

            // Atualizar Filtro de Turmas (Semestres)
            const selecaoAtualTurma = filtroTurma.value;
            filtroTurma.innerHTML = '<option value="todos">TODOS OS SEMESTRES</option>';
            const turmasUnicas = [...new Set(todasEnviadas.map(r => r.semestre))].filter(Boolean).sort();
            turmasUnicas.forEach(t => {
                const opt = document.createElement('option');
                opt.value = t;
                opt.innerText = t.toUpperCase();
                if(t === selecaoAtualTurma) opt.selected = true;
                filtroTurma.appendChild(opt);
            });

            // Aplicar Filtros no Cache (Apenas por Semestre agora)
            enviadasCache = todasEnviadas.filter(r => {
                return filtroTurma.value === "todos" || r.semestre === filtroTurma.value;
            });

            if (enviadasCache.length === 0) {
                containerDados.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8; font-weight:700;">NENHUMA ATIVIDADE NESTE FILTRO.</p>';
                return;
            }

            const itensPorPagina = 8;
            const totalPaginas = Math.ceil(enviadasCache.length / itensPorPagina);
            const inicio = (window.paginaAtualEnviadas - 1) * itensPorPagina;
            const itensPagina = enviadasCache.slice(inicio, inicio + itensPorPagina);

            let htmlAtividades = itensPagina.map(data => {
                const dataFormatada = data.prazo ? data.prazo.split('-').reverse().join('/') : "";
                return `
                <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #003058; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 45px; box-sizing: border-box;">
                    <div style="flex: 1; display: flex; align-items: center; overflow: hidden;">
                        <span style="font-size:9px; padding:2px 6px; background:#003058; color:white; border-radius:4px; font-weight:700; white-space:nowrap;">${data.semestre}</span>
                    </div>
                    <div style="flex: 2; display: flex; justify-content: center; align-items: center; overflow: hidden; padding: 0 10px;">
                        <h3 style="margin:0; color:#003058; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align: center;">${data.titulo}</h3>
                    </div>
                    <div style="flex: 1.5; display: flex; justify-content: flex-end; align-items: center; gap: 12px;">
                        <span style="font-size:11px; color:#94a3b8; white-space:nowrap; font-weight: 500;">${dataFormatada}</span>
                        <div style="display: flex; gap: 5px;">
                            <button onclick="window.visualizarAtividadeGram('${data.id}')" style="background:#e0f2fe; color:#0369a1; border:none; border-radius:6px; padding:6px 10px; cursor:pointer; height:30px;"><i class="fa-solid fa-eye"></i></button>
                            <button onclick="window.prepararEdicaoGramatica('${data.id}')" style="background:#f1f5f9; color:#003058; border:none; border-radius:6px; padding:6px 10px; cursor:pointer; height:30px;"><i class="fa-solid fa-pen-to-square"></i></button>
                            <button onclick="window.excluirAtividadeGram('${data.id}')" style="background:#fee2e2; color:#ef4444; border:none; border-radius:6px; padding:6px 10px; cursor:pointer; height:30px;"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    </div>
                </div>`;
            }).join('');

            let htmlPaginacao = '';
            if (totalPaginas > 1) {
                htmlPaginacao = `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:20px; margin-bottom:20px;">
                    <button onclick="if(window.paginaAtualEnviadas > 1) { window.paginaAtualEnviadas--; window.carregarAtividadesEnviadasGram(); }" 
                        style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:${window.paginaAtualEnviadas === 1 ? 'not-allowed' : 'pointer'}; opacity:${window.paginaAtualEnviadas === 1 ? '0.5' : '1'}; display:flex; align-items:center; justify-content:center;">
                        <i class="fa-solid fa-chevron-left" style="color:#64748b;"></i>
                    </button>`;
                
                for (let i = 1; i <= totalPaginas; i++) {
                    const ativa = i === window.paginaAtualEnviadas;
                    htmlPaginacao += `<button onclick="window.paginaAtualEnviadas=${i}; window.carregarAtividadesEnviadasGram();" style="width:40px; height:40px; border-radius:10px; border:1px solid ${ativa ? '#003058' : '#e2e8f0'}; background:${ativa ? '#003058' : 'white'}; color:${ativa ? 'white' : '#64748b'}; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:all .2s;">${i}</button>`;
                }

                htmlPaginacao += `<button onclick="if(window.paginaAtualEnviadas < ${totalPaginas}) { window.paginaAtualEnviadas++; window.carregarAtividadesEnviadasGram(); }" 
                        style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:${window.paginaAtualEnviadas === totalPaginas ? 'not-allowed' : 'pointer'}; opacity:${window.paginaAtualEnviadas === totalPaginas ? '0.5' : '1'}; display:flex; align-items:center; justify-content:center;">
                        <i class="fa-solid fa-chevron-right" style="color:#64748b;"></i>
                    </button></div>`;
            }

            containerDados.innerHTML = htmlAtividades + htmlPaginacao;

        } catch (e) { 
            console.error(e);
            containerDados.innerHTML = '<p style="text-align:center; color:red; padding:20px;">Erro ao carregar enviadas.</p>'; 
        }
    };

    window.mudarPaginaGram = (novaPagina) => {
        window.paginaAtualEnviadas = novaPagina;
        window.carregarAtividadesEnviadasGram();
    };

    // --- CARREGAMENTO RECEBIDAS COM FILTRO ---
    // --- CARREGAMENTO RECEBIDAS COM FILTRO ---
    window.paginaAtualRecebidas = 1;
    window.carregarRecebidasGram = async () => {
        const containerBase = document.getElementById('lista-recebidas-content');
        if (!document.getElementById('filtro-recebidas-turma')) {
            containerBase.innerHTML = `
                <div id="container-filtro-recebidas" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 0px; padding: 0 15px; margin-top: -12px;">
                    <label class="label-sutil" style="margin:0;">Turma:</label>
                    <select id="filtro-recebidas-turma" class="input-premium" style="width:140px; margin:0; height:32px; font-size:11px;" onchange="window.carregarRecebidasGram()">
                        <option value="todos">TODAS AS TURMAS</option>
                    </select>
                    <label class="label-sutil" style="margin:0;">Aluno:</label>
                    <select id="filtro-recebidas-aluno" class="input-premium" style="width:140px; margin:0; height:32px; font-size:11px;" onchange="window.carregarRecebidasGram()">
                        <option value="todos">TODOS OS ALUNOS</option>
                    </select>
                    <label class="label-sutil" style="margin:0;">Atividade:</label>
                    <select id="filtro-recebidas-titulo" class="input-premium" style="width:160px; margin:0; height:32px; font-size:11px;" onchange="window.carregarRecebidasGram()">
                        <option value="todos">TODAS AS ATIVIDADES</option>
                    </select>
                </div>
                <div id="lista-recebidas-dados"></div>`;
        }

        const containerDados = document.getElementById('lista-recebidas-dados');
        const fTurma = document.getElementById('filtro-recebidas-turma');
        const fAluno = document.getElementById('filtro-recebidas-aluno');
        const fTitulo = document.getElementById('filtro-recebidas-titulo');

        if (event && event.type === 'change') {
            window.paginaAtualRecebidas = 1;
        }

        containerDados.innerHTML = `
            <div class="p4f-loader-wrapper">
                <div class="p4f-loader-ring"></div>
                <p class="p4f-loader-text-modern">Buscando atividades...</p>
            </div>
        `;

        try {
            const { onSnapshot } = window.fsMethods;
            const auth = window.authMethods.getAuth();
            const userAtual = auth.currentUser;

            const qMinhasTurmas = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
            const snapMinhasTurmas = await getDocs(qMinhasTurmas);
            const senhasDasMinhasTurmas = snapMinhasTurmas.docs.map(t => t.data().senha);
            
            const infoTurmasMap = {};
            snapMinhasTurmas.forEach(d => {
                const dt = d.data();
                infoTurmasMap[dt.senha] = {
                    nome: dt.nomeCustomizado || dt.nome || dt.senha,
                    semestre: dt.semestre || "-"
                };
            });

            const q = query(collection(db, "respostas_alunos"), where("tipo", "==", "gramatica"));

            if (window.unsubscribeRecebidasGram) window.unsubscribeRecebidasGram();

            window.unsubscribeRecebidasGram = onSnapshot(q, async (snapshot) => {
                const promessas = snapshot.docs.map(async (d) => {
                    const data = d.data();
                    const alunoDoc = await getDoc(doc(db, "usuarios", data.alunoId));
                    const alunoData = alunoDoc.exists() ? alunoDoc.data() : {};
                    const senhaTurmaAluno = (alunoData.turma || "").trim();
                    if (!senhasDasMinhasTurmas.includes(senhaTurmaAluno)) return null;
                    const infoT = infoTurmasMap[senhaTurmaAluno] || { nome: "-", semestre: "-" };
                    return { id: d.id, nomeAluno: alunoData.nome || "Aluno", turmaExibicao: infoT.nome, semestreExibicao: infoT.semestre, ...data };
                });
                
                const resultadosTodos = await Promise.all(promessas);
                const todasRecebidas = resultadosTodos.filter(r => r !== null);
                
                // 1. Atualizar Filtro de Turmas
                const selTurma = fTurma.value;
                fTurma.innerHTML = '<option value="todos">TODAS AS TURMAS</option>';
                [...new Set(todasRecebidas.map(r => r.turmaExibicao))].sort().forEach(t => {
                    const opt = document.createElement('option');
                    opt.value = t; opt.innerText = t;
                    if(t === selTurma) opt.selected = true;
                    fTurma.appendChild(opt);
                });

                // 2. Atualizar Filtro de Alunos (Dependente da Turma)
                const selAluno = fAluno.value;
                fAluno.innerHTML = '<option value="todos">TODOS OS ALUNOS</option>';
                const listaAlunosFiltrados = todasRecebidas.filter(r => fTurma.value === "todos" || r.turmaExibicao === fTurma.value);
                [...new Set(listaAlunosFiltrados.map(r => r.nomeAluno))].sort().forEach(a => {
                    const opt = document.createElement('option');
                    opt.value = a; opt.innerText = a.toUpperCase();
                    if(a === selAluno) opt.selected = true;
                    fAluno.appendChild(opt);
                });

                // 3. Atualizar Filtro de Atividades
                const selTitulo = fTitulo.value;
                fTitulo.innerHTML = '<option value="todos">TODAS AS ATIVIDADES</option>';
                const listaTitulosFiltrados = listaAlunosFiltrados.filter(r => fAluno.value === "todos" || r.nomeAluno === fAluno.value);
                [...new Set(listaTitulosFiltrados.map(r => r.titulo))].sort().forEach(t => {
                    const opt = document.createElement('option');
                    opt.value = t; opt.innerText = t.toUpperCase();
                    if(t === selTitulo) opt.selected = true;
                    fTitulo.appendChild(opt);
                });

                // Filtrar Cache Final para Renderização
                recebidasCache = todasRecebidas.filter(r => {
                    return (fTurma.value === "todos" || r.turmaExibicao === fTurma.value) &&
                           (fAluno.value === "todos" || r.nomeAluno === fAluno.value) &&
                           (fTitulo.value === "todos" || r.titulo === fTitulo.value);
                });

                recebidasCache.sort((a, b) => (b.dataEntrega?.seconds || 0) - (a.dataEntrega?.seconds || 0));

                if (recebidasCache.length === 0) {
                    containerDados.innerHTML = '<p style="padding:20px; text-align:center; color:#94a3b8;">Nenhuma resposta encontrada.</p>';
                    return;
                }

                const itensPorPagina = 8;
                const totalPaginas = Math.ceil(recebidasCache.length / itensPorPagina);
                const inicio = (window.paginaAtualRecebidas - 1) * itensPorPagina;
                const itensPagina = recebidasCache.slice(inicio, inicio + itensPorPagina);

                let htmlLista = itensPagina.map(data => {
                    const dt = data.dataEntrega?.seconds ? new Date(data.dataEntrega.seconds * 1000) : null;
                    const dataFormatada = dt ? dt.toLocaleDateString('pt-BR') : '--/--/--';
                    const horaFormatada = dt ? dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--';

                    return `
                    <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #10b981; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 45px; box-sizing: border-box;">
                        <div style="flex: 2; display: flex; align-items: center; gap: 10px; overflow: hidden;">
                            <i class="fa-solid fa-face-smile" style="color: #10b981; font-size: 22px; flex-shrink: 0;"></i>
                            <span style="color: #003058; font-size: 11px; font-weight: 800; white-space: nowrap;">${data.turmaExibicao || ''}</span>
                            <h3 style="margin:0; color:#003058; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-transform: uppercase;">${data.nomeAluno}</h3>
                        </div>
                        <div style="flex: 1; text-align:center; font-size:11px; color:#94a3b8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:0 5px;">${data.titulo}</div>
                        <div style="flex: 2.2; display: flex; justify-content: flex-end; align-items: center; gap:10px;">
                            <div style="display: flex; flex-direction: column; align-items: flex-end; line-height: 1.1;">
                                <span style="font-size: 9px; color: #64748b; font-weight: 700;">${dataFormatada}</span>
                                <span style="font-size: 9px; color: #94a3b8; font-weight: 600;">${horaFormatada}</span>
                            </div>
                            <span style="font-size:11px; padding:4px 12px; background:#10b981; color:white; border-radius:6px; font-weight:800; white-space:nowrap;">NOTA: ${data.nota}</span>
                        </div>
                    </div>`;
                }).join('');

                let htmlPaginacao = '';
                if (totalPaginas > 1) {
                    htmlPaginacao = `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:20px; margin-bottom:20px;">
                        <button onclick="if(window.paginaAtualRecebidas > 1) window.irParaPaginaRecebidas(${window.paginaAtualRecebidas - 1})" 
                            style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                            <i class="fa-solid fa-chevron-left" style="color:#64748b;"></i>
                        </button>`;
                    
                    const maxVisible = 10;
                    let startPage = Math.max(1, window.paginaAtualRecebidas - Math.floor(maxVisible / 2));
                    let endPage = startPage + maxVisible - 1;
                    if (endPage > totalPaginas) { endPage = totalPaginas; startPage = Math.max(1, endPage - maxVisible + 1); }

                    for (let i = startPage; i <= endPage; i++) {
                        const ativa = i === window.paginaAtualRecebidas;
                        htmlPaginacao += `<button onclick="window.irParaPaginaRecebidas(${i})" style="width:40px; height:40px; border-radius:10px; border:1px solid ${ativa ? '#003058' : '#e2e8f0'}; background:${ativa ? '#003058' : 'white'}; color:${ativa ? 'white' : '#64748b'}; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center;">${i}</button>`;
                    }

                    htmlPaginacao += `<button onclick="if(window.paginaAtualRecebidas < ${totalPaginas}) window.irParaPaginaRecebidas(${window.paginaAtualRecebidas + 1})" 
                            style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                            <i class="fa-solid fa-chevron-right" style="color:#64748b;"></i>
                        </button></div>`;
                }

                containerDados.innerHTML = htmlLista + htmlPaginacao;
            });

        } catch (e) { 
            console.error(e);
            containerDados.innerHTML = '<p style="text-align:center; padding:20px;">Erro ao carregar atividades recebidas.</p>'; 
        }
    };

    window.irParaPaginaEnviadas = (num) => {
        window.paginaAtualEnviadas = num;
        window.carregarAtividadesEnviadasGram();
    };

    window.irParaPaginaRecebidas = (num) => {
        window.paginaAtualRecebidas = num;
        window.carregarRecebidasGram();
    };

window.carregarAlunosPendentesGram = async () => {
    const container = document.getElementById('lista-pendentes-content');
    if (!container) return;
    container.innerHTML = `<div class="p4f-loader-wrapper"><div class="p4f-loader-ring"></div><p class="p4f-loader-text-modern">Buscando pendências...</p></div>`;
    try {
        const userAtual = window.authMethods.getAuth().currentUser;
        if (!userAtual) return;
        
        const qTurmas = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
        const snapTurmas = await getDocs(qTurmas);
        const turmasProf = [];
        snapTurmas.forEach(d => {
            const data = d.data();
            turmasProf.push({ 
                id: d.id, 
                senha: data.senha, 
                semestreOriginal: data.semestre, 
                nomeExibicao: (data.nomeCustomizado || data.nome || data.senha).toUpperCase() 
            });
        });

        const qPropostas = query(collection(db, "atividades_enviadas"), where("professorId", "==", userAtual.uid), where("tipo", "==", "gramatica"));
        const snapPropostas = await getDocs(qPropostas);
        const propostasProf = [];
        snapPropostas.forEach(d => propostasProf.push({ id: d.id, ...d.data() }));

        window.renderizarInterfacePendentesGram(turmasProf, propostasProf);
    } catch (e) { 
        console.error(e);
        container.innerHTML = '<p style="color:red; padding:20px;">Erro ao carregar.</p>'; 
    }
};

window.renderizarInterfacePendentesGram = (turmas, propostas) => {
    const container = document.getElementById('lista-pendentes-content');
    container.innerHTML = `
        <div id="container-filtro-pendentes" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 0px; padding: 0 15px; margin-top: -12px;">
            <label class="label-sutil" style="margin:0;">Turma:</label>
            <select id="filtro-pendentes-turma" class="input-premium" style="width:160px; margin:0; height:32px; font-size:11px;" onchange="window.atualizarAtividadesPendentesGram()">
                <option value="todos" selected>TODAS AS TURMAS</option>
                ${turmas.map(t => `<option value="${t.senha}">${t.nomeExibicao}</option>`).join('')}
            </select>
            <label class="label-sutil" style="margin:0;">Atividade:</label>
            <select id="filtro-pendentes-titulo" class="input-premium" style="width:200px; margin:0; height:32px; font-size:11px;">
                <option value="todos" selected>TODAS AS ATIVIDADES</option>
            </select>
        </div>
        <div id="lista-pendentes-dados"></div>`;

    const fTurma = document.getElementById('filtro-pendentes-turma');
    const fTitulo = document.getElementById('filtro-pendentes-titulo');

    const atualizarAtividadesPendentesGram = () => {
        const senha = fTurma.value;
        const filtradas = propostas.filter(p => {
            if (senha === "todos") return true;
            const turmaInfo = turmas.find(t => t.senha === senha);
            const semestreAlvo = turmaInfo ? turmaInfo.semestreOriginal : null;
            
            // Cruza tanto pelo semestre da turma quanto pela senha direta/array
            const matchSemestre = semestreAlvo && p.semestre && p.semestre.trim() === semestreAlvo.trim();
            const matchTurmaDireta = p.turma === senha || (p.turmasSelecionadas && p.turmasSelecionadas.includes(senha));
            return matchSemestre || matchTurmaDireta;
        });

        const titulosUnicos = [...new Set(filtradas.map(p => p.titulo))].sort();
        fTitulo.innerHTML = '<option value="todos" selected>TODAS AS ATIVIDADES</option>' + 
            titulosUnicos.map(t => `<option value="${t}">${t.toUpperCase()}</option>`).join('');
    };

    fTurma.onchange = () => {
        atualizarAtividadesPendentesGram();
        document.getElementById('lista-pendentes-dados').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA ATIVIDADE PARA VER QUEM AINDA NÃO ENVIOU.</p>';
    };

    fTitulo.onchange = () => {
        if (fTitulo.value === "todos") {
            document.getElementById('lista-pendentes-dados').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA ATIVIDADE ESPECÍFICA.</p>';
        } else {
            window.buscarAlunosQueFaltamGram(fTurma.value, fTitulo.value);
        }
    };

    atualizarAtividadesPendentesGram();
    document.getElementById('lista-pendentes-dados').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA TURMA PARA VER QUEM AINDA NÃO ENVIOU.</p>';
};

window.buscarAlunosQueFaltamGram = async (senhaTurma, tituloAtv) => {
    const listaDados = document.getElementById('lista-pendentes-dados');
    if(!listaDados || tituloAtv === "todos") return;

    listaDados.innerHTML = `
        <div class="p4f-loader-wrapper">
            <div class="p4f-loader-ring"></div>
            <p class="p4f-loader-text-modern">Buscando pendências...</p>
        </div>`;

    try {
        const userAtual = window.authMethods.getAuth().currentUser;
        
        const qP = query(collection(db, "atividades_enviadas"), where("professorId", "==", userAtual.uid), where("titulo", "==", tituloAtv), where("tipo", "==", "gramatica"));
        const snapP = await getDocs(qP);
        let dataPrazo = 'SEM PRAZO';
        let atvIdSet = new Set();

        snapP.forEach(docAtv => {
            atvIdSet.add(docAtv.id);
            const pDoc = docAtv.data();
            if (pDoc.prazo) {
                const partes = pDoc.prazo.split('-');
                dataPrazo = `${partes[2]}/${partes[1]}/${partes[0]}`;
            }
        });
        window.prazoAtualPendentesGram = dataPrazo;

        let qAlunos;
        if (senhaTurma === "todos") {
            const qT = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
            const snapT = await getDocs(qT);
            const senhasTurmas = [];
            snapT.forEach(d => senhasTurmas.push(d.data().senha));
            if (senhasTurmas.length === 0) return;
            qAlunos = query(collection(db, "usuarios"), where("turma", "in", senhasTurmas));
        } else {
            qAlunos = query(collection(db, "usuarios"), where("turma", "==", senhaTurma));
        }

        const snapAlunos = await getDocs(qAlunos);
        let alunosTurma = [];
        snapAlunos.forEach(d => { alunosTurma.push({ uid: d.id, nome: d.data().nome }); });

        const qEntregues = query(collection(db, "respostas_alunos"), where("tipo", "==", "gramatica"));
        const snapEntregues = await getDocs(qEntregues);
        const entregaramIds = new Set();
        
        snapEntregues.forEach(d => {
            const rData = d.data();
            if (atvIdSet.has(rData.atividadeId)) {
                entregaramIds.add(rData.alunoId);
            }
        });

        pendentesCache = alunosTurma.filter(aluno => !entregaramIds.has(aluno.uid));
        pendentesCache.sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
        
        window.paginaAtualPendentesGram = 1;
        window.renderizarListaPendentesGramPaginada();

    } catch (e) { 
        console.error(e);
        listaDados.innerHTML = '<p style="color:red; text-align:center; padding:20px;">Erro ao carregar lista.</p>'; 
    }
};

window.renderizarListaPendentesGramPaginada = () => {
    const containerDados = document.getElementById('lista-pendentes-dados');
    if (!containerDados) return;

    if (pendentesCache.length === 0) {
        containerDados.innerHTML = '<p style="padding:40px; color:#10b981; text-align:center; font-weight:800;">TODA A TURMA JÁ FEZ! 🎉</p>';
        return;
    }

    const prazoLabel = window.prazoAtualPendentesGram || "---";
    const itensPorPaginaPendentes = 8;
    const totalPaginas = Math.ceil(pendentesCache.length / itensPorPaginaPendentes);
    const inicio = (window.paginaAtualPendentesGram - 1) * itensPorPaginaPendentes;
    const listaFinal = pendentesCache.slice(inicio, inicio + itensPorPaginaPendentes);

    let html = listaFinal.map(aluno => `
        <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #ef4444; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 45px; box-sizing: border-box; will-change: transform; contain: layout;">
            <div style="flex: 2; display: flex; align-items: center; gap: 10px; overflow: hidden;">
                <i class="fa-solid fa-face-frown" style="color: #ef4444; font-size: 22px; flex-shrink: 0; transform: translateZ(0);"></i>
                <h4 style="margin:0; color:#003058; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight: 800; text-transform: uppercase;">${aluno.nome || 'Sem Nome'}</h4>
            </div>
            <div style="flex: 1.5; display: flex; justify-content: flex-end; align-items: center; gap:12px;">
                <span style="font-size: 9px; color: #94a3b8; font-weight: 800; text-transform: uppercase; white-space: nowrap;">PRAZO: ${prazoLabel}</span>
                <span style="font-size:9px; padding:0 12px; background:#ef4444; color:white; border-radius:6px; font-weight:800; white-space:nowrap; height: 24px; display: flex; align-items: center; box-shadow: 0 2px 4px rgba(239,68,68,0.2);">
                    NÃO FEZ AINDA
                </span>
            </div>
        </div>`).join('');

    if (totalPaginas > 1) {
        html += `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:30px; margin-bottom: 20px;">`;
        for (let i = 1; i <= totalPaginas; i++) {
            const estaAtiva = i === window.paginaAtualPendentesGram;
            html += `
                <button onclick="window.paginaAtualPendentesGram=${i}; window.renderizarListaPendentesGramPaginada()" style="
                    width: 40px; height: 40px; border-radius: 10px; border: 1px solid ${estaAtiva ? '#003058' : '#e2e8f0'}; background: ${estaAtiva ? '#003058' : 'white'}; color: ${estaAtiva ? 'white' : '#64748b'}; font-weight: 700; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center;
                ">${i}</button>`;
        }
        html += `</div>`;
    }
    containerDados.innerHTML = html;
};

    // --- VISUALIZAÇÃO ---
window.visualizarAtividadeGram = (id) => {
    const item = enviadasCache.find(atv => atv.id === id);
    if (!item) {
        console.error("Atividade não encontrada no cache.");
        return;
    }

    const modal = document.getElementById('modal-preview-gram');
    const content = document.getElementById('modal-preview-content');

    // Ajuste de largura para o modo apresentação
    modal.querySelector('.modal-gram-content').style.maxWidth = "950px";
    modal.querySelector('.modal-gram-content').style.width = "90%";

    // Estado local para controle individual de respostas
    let questoesReveladas = {};

    const renderContent = (showAll = false) => {
        const paneContexto = content.querySelector('.scroll-pane-contexto');
        const paneQuestoes = content.querySelector('.scroll-pane-questoes');
        const scrollPosContexto = paneContexto ? paneContexto.scrollTop : 0;
        const scrollPosQuestoes = paneQuestoes ? paneQuestoes.scrollTop : 0;

        const temContexto = !!(item.textoContexto || item.fotoTextoContexto);

        let questHtml = item.questoes.map((q, i) => {
            const isVisible = showAll || questoesReveladas[i];

            return `
                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 16px; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                    <div style="display: flex; gap: 20px; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 250px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                                <span style="display: inline-block; padding: 2px 10px; background: #003058; color: #fff; border-radius: 6px; font-size: 11px; font-weight: 800;">QUESTÃO ${i + 1}</span>
                                <button onclick="window.toggleRevelarQuestao(${i})" style="border:none; background:none; cursor:pointer; color: ${isVisible ? '#003058' : '#cbd5e1'}; font-size: 16px; transition: 0.3s;" title="Revelar Gabarito desta questão">
                                    <i class="fa-solid ${isVisible ? 'fa-eye' : 'fa-eye-slash'}"></i>
                                </button>
                            </div>
                            <p style="font-weight: 600; color: #1e293b; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">${q.enunciado}</p>
                            
                            <div style="display: grid; gap: 10px; max-width: ${temContexto ? 'none' : '600px'};">
                                ${['A', 'B', 'C'].map(opt => {
                                    const isCorrect = q.correta === opt;
                                    const highlight = isVisible && isCorrect;
                                    return `
                                        <div style="display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 12px; font-size: 14px; border: 1px solid ${highlight ? '#003058' : '#f1f5f9'}; background: ${highlight ? '#f0f7ff' : '#fff'}; transition: 0.2s;">
                                            <span style="font-weight: 800; color: ${highlight ? '#003058' : '#94a3b8'}; width: 20px;">${opt})</span>
                                            <span style="color: ${highlight ? '#003058' : '#475569'}; font-weight: ${highlight ? '700' : '400'};">${q.opcoes[opt]}</span>
                                            ${highlight ? '<i class="fa-solid fa-circle-check" style="margin-left: auto; color: #003058;"></i>' : ''}
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                        ${q.imagem ? `
                            <div style="width: ${temContexto ? '180px' : '220px'};">
                                <img src="${q.imagem}" style="width: 100%; height: auto; max-height: 250px; object-fit: cover; border-radius: 12px; border: 4px solid #f8fafc; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                            </div>
                        ` : ''}
                    </div>
                </div>
            `;
        }).join('');

        content.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 25px; border-bottom: 2px solid #f1f5f9; padding-bottom: 15px;">
                <div>
                    <h2 style="font-size: 26px; color: #003058; font-weight: 800; margin: 0; letter-spacing: -1px;">${item.titulo}</h2>
                    <span style="font-size: 12px; color: #64748b; font-weight: 600;"><i class="fa-solid fa-calendar-day"></i> Prazo: ${item.prazo ? item.prazo.split('-').reverse().join('/') : 'S/P'} | <i class="fa-solid fa-layer-group"></i> ${item.semestre}</span>
                </div>
                
                <div style="display: flex; align-items: center; gap: 12px; background: #f1f5f9; padding: 8px 16px; border-radius: 30px; border: 1px solid #e2e8f0;">
                    <span style="font-size: 11px; font-weight: 800; color: #003058; text-transform: uppercase;">Gabarito Total</span>
                    <label class="switch-gram" style="position: relative; display: inline-block; width: 40px; height: 22px; cursor:pointer;">
                        <input type="checkbox" id="toggle-answers-gram" ${showAll ? 'checked' : ''} style="opacity: 0; width: 0; height: 0;">
                        <span style="position: absolute; inset: 0; background-color: #cbd5e1; transition: .4s; border-radius: 34px;"></span>
                    </label>
                </div>
            </div>

            <div style="display: flex; gap: 30px; max-height: 70vh; overflow: hidden;">
                ${temContexto ? `
                <div class="scroll-pane-contexto" style="flex: 0.8; overflow-y: auto; padding-right: 15px; border-right: 1px solid #f1f5f9;">
                    <h4 style="font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 15px; font-weight: 800;">Material de Apoio</h4>
                    ${item.fotoTextoContexto ? `<img src="${item.fotoTextoContexto}" style="width: 100%; border-radius: 14px; margin-bottom: 20px; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1);">` : ''}
                    ${item.textoContexto ? `
                    <div style="background: #fff; padding: 25px; border-radius: 18px; border: 1px solid #e2e8f0; border-top: 5px solid #003058;">
                        <h3 style="margin-top: 0; font-size: 18px; color: #003058; font-weight: 700; margin-bottom: 15px;">${item.tituloTextoContexto || 'Texto Base'}</h3>
                        <p style="font-size: 15px; line-height: 1.8; color: #334155; white-space: pre-wrap; text-align: justify;">${item.textoContexto}</p>
                    </div>` : ''}
                </div>` : ''}

                <div class="scroll-pane-questoes" style="flex: ${temContexto ? '1.2' : '1'}; overflow-y: auto; padding-right: 8px;">
                    <h4 style="font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 15px; font-weight: 800;">Questões da Atividade</h4>
                    ${questHtml}
                </div>
            </div>

            <style>
                .switch-gram input:checked + span { background-color: #003058; }
                .switch-gram span:before { position: absolute; content: ""; height: 16px; width: 16px; left: 3px; bottom: 3px; background-color: white; transition: .4s; border-radius: 50%; }
                .switch-gram input:checked + span:before { transform: translateX(18px); }
            </style>
        `;

        const newPaneContexto = content.querySelector('.scroll-pane-contexto');
        const newPaneQuestoes = content.querySelector('.scroll-pane-questoes');
        if (newPaneContexto) newPaneContexto.scrollTop = scrollPosContexto;
        if (newPaneQuestoes) newPaneQuestoes.scrollTop = scrollPosQuestoes;

        document.getElementById('toggle-answers-gram').addEventListener('change', (e) => {
            renderContent(e.target.checked);
        });
    };

    // Função global para o clique no "olho" de cada questão
    window.toggleRevelarQuestao = (index) => {
        questoesReveladas[index] = !questoesReveladas[index];
        const isAllChecked = document.getElementById('toggle-answers-gram').checked;
        renderContent(isAllChecked);
    };

    renderContent(false);
    modal.style.display = 'flex';
};

window.closePreviewGram = () => { document.getElementById('modal-preview-gram').style.display = 'none'; };

    // --- EDIÇÃO ---
    window.prepararEdicaoGramatica = (id) => {
        const item = enviadasCache.find(atv => atv.id === id);
        if(!item) return;
        idEditandoGram = id;
        window.switchMainTabGram('criar');
        document.getElementById('titulo-gram').value = item.titulo || "";
        document.getElementById('prazo-gram').value = item.prazo || "";
        document.getElementById('explicacao-atv-gram').value = item.explicacao || "";
        document.getElementById('titulo-contexto-gram').value = item.tituloTextoContexto || "";
        document.getElementById('texto-contexto-gram').value = item.textoContexto || "";
        if(item.fotoTextoContexto) {
            document.getElementById('img-prev-gram-texto').src = item.fotoTextoContexto;
            document.getElementById('img-wrapper-gram-texto').style.display = 'block';
        } else { window.removerFotoGram('texto', false); }
        document.querySelectorAll('#turma-pills-gram .btn-turma-pill').forEach(btn => {
            btn.classList.remove('active');
            if(btn.dataset.nome === item.semestre) btn.classList.add('active');
        });
        for(let i=1; i<=10; i++) {
            document.getElementById(`enunc-gram-${i}`).value = "";
            document.getElementById(`opt-a-${i}`).value = "";
            document.getElementById(`opt-b-${i}`).value = "";
            document.getElementById(`opt-c-${i}`).value = "";
            window.removerFotoGram(i, false);
        }
        item.questoes.forEach((q, idx) => {
            const n = idx + 1;
            document.getElementById(`enunc-gram-${n}`).value = q.enunciado;
            document.getElementById(`opt-a-${n}`).value = q.opcoes.A;
            document.getElementById(`opt-b-${n}`).value = q.opcoes.B;
            document.getElementById(`opt-c-${n}`).value = q.opcoes.C;
            document.getElementById(`correct-${n}`).value = q.correta;
            if(q.imagem) {
                document.getElementById(`img-prev-gram-${n}`).src = q.imagem;
                document.getElementById(`img-wrapper-gram-${n}`).style.display = 'block';
            }
        });
        document.querySelector('.btn-publish-gram').innerText = "ATUALIZAR ATIVIDADE AGORA";
    };

    // --- SALVAMENTO ---
window.enviarAtividadeGramatica = async (isAutoSave = false) => {

    const btnPublish = document.querySelector('.btn-publish-gram');

    // Evita clique duplo
    if (!isAutoSave && btnPublish && btnPublish.disabled) {
        return;
    }

    const semestreBtn = document.querySelector('.btn-turma-pill.active');
    const titulo = (document.getElementById('titulo-gram')?.value || "").trim();
    const prazoInput = document.getElementById('prazo-gram')?.value || "";

    // ========================
    // 🔎 VALIDAÇÕES PRIMEIRO
    // ========================
    if (!isAutoSave) {
        if (!semestreBtn || !titulo || !prazoInput) {
            return window.showAlertGram("Atenção", "Preencha o título, prazo e selecione o semestre!", "error");
        }

        let temQuestaoValida = false;
        for (let i = 1; i <= 10; i++) {
            const enunc = (document.getElementById(`enunc-gram-${i}`)?.value || "").trim();
            const optA = (document.getElementById(`opt-a-${i}`)?.value || "").trim();
            const optB = (document.getElementById(`opt-b-${i}`)?.value || "").trim();
            const optC = (document.getElementById(`opt-c-${i}`)?.value || "").trim();
            if (enunc && optA && optB && optC) {
                temQuestaoValida = true;
                break;
            }
        }

        if (!temQuestaoValida) {
            return window.showAlertGram("Atividade Vazia", "Crie pelo menos uma questão completa antes de publicar.", "error");
        }
    }

    try {
        const auth = window.authMethods.getAuth();
        const profId = auth.currentUser.uid;

        const uploadPromises = [];

        // ========================
        // 📷 CONTEXTO
        // ========================
        let fotoTextoUrl = null;
        const wrapperTexto = document.getElementById('img-wrapper-gram-texto');

        if (wrapperTexto && wrapperTexto.style.display === 'block') {
            const srcAtual = document.getElementById('img-prev-gram-texto').src;

            if (gramImagesFiles['texto']) {
                const p = uploadImageGram(
                    gramImagesFiles['texto'],
                    `gramatica/${profId}/ctx_${Date.now()}.jpg`
                ).then(url => {
                    fotoTextoUrl = url;
                    delete gramImagesFiles['texto'];
                });
                uploadPromises.push(p);

            } else if (srcAtual.startsWith('http')) {
                fotoTextoUrl = srcAtual;
            }
        }

        // ========================
        // ❓ QUESTÕES
        // ========================
        let questoes = [];

        for (let i = 1; i <= 10; i++) {
            const enunc = document.getElementById(`enunc-gram-${i}`).value;

            if (enunc.trim()) {
                const qObj = {
                    enunciado: enunc,
                    opcoes: {
                        A: document.getElementById(`opt-a-${i}`).value,
                        B: document.getElementById(`opt-b-${i}`).value,
                        C: document.getElementById(`opt-c-${i}`).value
                    },
                    correta: document.getElementById(`correct-${i}`).value,
                    imagem: null
                };

                const wrapperImg = document.getElementById(`img-wrapper-gram-${i}`);

                if (wrapperImg && wrapperImg.style.display === 'block') {
                    const srcQuestao = document.getElementById(`img-prev-gram-${i}`).src;

                    if (gramImagesFiles[i]) {
                        const p = uploadImageGram(
                            gramImagesFiles[i],
                            `gramatica/${profId}/q${i}_${Date.now()}.jpg`
                        ).then(url => {
                            qObj.imagem = url;
                            delete gramImagesFiles[i];
                        });
                        uploadPromises.push(p);

                    } else if (srcQuestao.startsWith('http')) {
                        qObj.imagem = srcQuestao;
                    }
                }

                questoes.push(qObj);
            }
        }

        // 🚀 Upload paralelo
        if (uploadPromises.length > 0) {
            await Promise.all(uploadPromises);
        }

        // ========================
        // 📦 DADOS
        // ========================
        const dados = {
            tipo: 'gramatica',
            professorId: profId,
            titulo,
            explicacao: (document.getElementById('explicacao-atv-gram')?.value || "").trim(),
            tituloTextoContexto: document.getElementById('titulo-contexto-gram').value,
            textoContexto: document.getElementById('texto-contexto-gram').value,
            fotoTextoContexto: fotoTextoUrl,
            semestre: semestreBtn ? semestreBtn.dataset.nome : "",
            turma: semestreBtn ? semestreBtn.dataset.senha : "",
            prazo: prazoInput,
            questoes,
            dataEnvio: serverTimestamp()
        };

        // ========================
        // 💾 SALVAR
        // ========================
      if (idEditandoGram) {
            if (!isAutoSave && btnPublish) {
                btnPublish.disabled = true;
                btnPublish.innerHTML = '<span class="spinner"></span> SALVANDO ALTERAÇÕES...';
            }

            const docRef = doc(db, "atividades_enviadas", idEditandoGram);
            await updateDoc(docRef, dados);

            if (!isAutoSave) {
                // Sincroniza notas dos alunos que já responderam (Recalcula com base no novo gabarito)
                const idAtvLimpo = String(idEditandoGram).trim();
                const qRespostas = query(collection(db, "respostas_alunos"), where("atividadeId", "==", idAtvLimpo));
                
                try {
                    const snapRespostas = await getDocs(qRespostas);
                    if (!snapRespostas.empty) {
                        const promessasDeCorrecao = snapRespostas.docs.map(docResp => {
                            const respData = docResp.data();
                            const mapaRespostasAluno = respData.respostas || {};
                            let novosAcertos = 0;
                            questoes.forEach((qG, index) => {
                                const rAluno = String(mapaRespostasAluno[index] || "").trim().toUpperCase();
                                const rCorreta = String(qG.correta || "").trim().toUpperCase();
                                if (rAluno !== "" && rAluno === rCorreta) novosAcertos++;
                            });
                            const calculoNota = ((novosAcertos / questoes.length) * 10).toFixed(1);
                            return updateDoc(doc(db, "respostas_alunos", docResp.id), { nota: String(calculoNota) });
                        });
                        await Promise.all(promessasDeCorrecao);
                    }
                } catch (errCorr) {
                    console.warn("Erro ao atualizar notas antigas:", errCorr);
                }

                localStorage.removeItem('p4f_rascunho_gramatica');
                localStorage.removeItem('p4f_import_gramatica');
                abasCarregadas.enviadas = false;
                abasCarregadas.recebidas = false;
                
                window.mostrarToastSucesso("Atividade atualizada com sucesso!");
                window.switchMainTabGram('enviadas');
                setTimeout(() => { window.carregarAtividadesEnviadasGram(); }, 300);
            }
        } else if (!isAutoSave) {
            const ref = await addDoc(collection(db, "atividades_enviadas"), dados);
            idEditandoGram = ref.id;
            
            localStorage.removeItem('p4f_rascunho_gramatica');
            localStorage.removeItem('p4f_import_gramatica');
            abasCarregadas.enviadas = false;
            abasCarregadas.recebidas = false;
            
            window.mostrarToastSucesso("Publicado com sucesso!");
            window.switchMainTabGram('enviadas');
            setTimeout(() => { window.carregarAtividadesEnviadasGram(); }, 300);
        }

    } catch (e) {
        console.error(e);
        if (!isAutoSave) {
            window.showAlertGram("Erro", "Falha ao salvar no servidor.", "error");
        }
    } finally {
        if (!isAutoSave && btnPublish) {
            btnPublish.disabled = false;
            btnPublish.innerText = idEditandoGram ? "ATUALIZAR ATIVIDADE AGORA" : "PUBLICAR ATIVIDADE AGORA";
        }
    }
};

    // --- EXCLUSÃO ---
    window.excluirAtividadeGram = (id) => {
        window.showConfirmGram("Excluir?", "Apagar a atividade e todas as imagens vinculadas?", async () => {
            try {
                const { ref, deleteObject } = window.storageMethods;
                const item = enviadasCache.find(atv => atv.id === id);
                
                if (item) {
                    // 1. Apagar foto do contexto se existir
                    if (item.fotoTextoContexto && item.fotoTextoContexto.includes('firebasestorage')) {
                        try {
                            const refCtx = ref(window.storage, item.fotoTextoContexto);
                            await deleteObject(refCtx);
                        } catch (e) { console.warn("Erro ao apagar foto de contexto no Storage", e); }
                    }

                    // 2. Apagar fotos das questões se existirem
                    if (item.questoes) {
                        for (let q of item.questoes) {
                            if (q.imagem && q.imagem.includes('firebasestorage')) {
                                try {
                                    const refQ = ref(window.storage, q.imagem);
                                    await deleteObject(refQ);
                                } catch (e) { console.warn("Erro ao apagar foto de questão no Storage", e); }
                            }
                        }
                    }
                }

                // 3. Apagar o documento no Firestore
                await deleteDoc(doc(db, "atividades_enviadas", id));
                abasCarregadas.enviadas = false;
                await window.carregarAtividadesEnviadasGram();
                abasCarregadas.enviadas = true;
                window.showAlertGram("Sucesso", "Atividade e arquivos removidos!");
            }
            catch (err) { 
                console.error(err);
                window.showAlertGram("Erro", "Não foi possível excluir totalmente.", "error"); 
            }
        });
    };

    // --- CARREGAR SEMESTRES CRIAR ---
    setTimeout(async () => {
        const div = document.getElementById('turma-pills-gram');
        if (!div) return;
        
        try {
            const auth = window.authMethods.getAuth();
            const userAtual = auth.currentUser;

            if (!userAtual) {
                div.innerHTML = "<p style='font-size:11px; color:red;'>Erro: Usuário não logado.</p>";
                return;
            }

            // 1. Busca as turmas onde o professorResponsavelId é o ID do usuário atual
            const q = query(
                collection(db, "turmas"), 
                where("professorResponsavelId", "==", userAtual.uid)
            );
            
            const snap = await getDocs(q);
            const mapaUnico = new Map();

            snap.forEach(d => {
                const data = d.data();
                // Usamos 'semestre' para o texto do botão e 'senha' para o filtro da atividade
                if (data.semestre && data.senha) {
                    mapaUnico.set(data.semestre.trim(), data.senha);
                }
            });

            // 2. Converte para Array e ordena logicamente
            const turmasLimpas = Array.from(mapaUnico, ([semestre, senha]) => ({ semestre, senha }));
            
            turmasLimpas.sort((a, b) => {
                const getVal = (s) => s.toLowerCase().includes('inter') ? 99 : (parseInt(s.replace(/\D/g,'')) || 0);
                return getVal(a.semestre) - getVal(b.semestre);
            });

            div.innerHTML = '';
            
            if (turmasLimpas.length === 0) {
                div.innerHTML = '<p style="font-size:11px; color:#94a3b8; padding:10px;">Nenhuma turma vinculada ao seu perfil.</p>';
                return;
            }

            // Tenta pegar os dados do localStorage
            const rawData = localStorage.getItem('p4f_import_gramatica');
            let dataImportada = null;
            
            // Só processa se realmente houver algo e NÃO for um reload (a limpeza do topo já deve ter agido)
            if (rawData) {
                try { 
                    dataImportada = JSON.parse(rawData); 
                } catch(e) { 
                    localStorage.removeItem('p4f_import_gramatica'); 
                    dataImportada = null;
                }
            }

            const origemBanco = dataImportada && dataImportada.origem === 'banco_atividades';

            turmasLimpas.forEach(t => {
                const btn = document.createElement('button');
                btn.className = 'btn-turma-pill';
                btn.innerText = t.semestre.toUpperCase();
                btn.dataset.nome = t.semestre;
                btn.dataset.senha = t.senha;

                if (origemBanco) {
                    btn.style.pointerEvents = 'none';
                    if (t.semestre === dataImportada.semestre) {
                        btn.classList.add('active');
                    } else {
                        btn.style.opacity = '0.3';
                    }
                } else {
                    btn.onclick = function () {
                        div.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                        this.classList.add('active');
                    };
                }
                div.appendChild(btn);
            });

            if (!origemBanco && div.firstChild) div.firstChild.classList.add('active');

        
            const tInput = document.getElementById('titulo-gram');
            const pInput = document.getElementById('prazo-gram');
            const ctxTit = document.getElementById('titulo-contexto-gram');
            const ctxTxt = document.getElementById('texto-contexto-gram');
            const btnPub = document.querySelector('.btn-publish-gram');

            // RECUPERAÇÃO DE RASCUNHO LOCAL
            const rascunhoSalvo = localStorage.getItem('p4f_rascunho_gramatica');
            if (rascunhoSalvo && !origemBanco && !idEditandoGram) {
                const data = JSON.parse(rascunhoSalvo);
                if (tInput) tInput.value = data.titulo || "";
                if (pInput) pInput.value = data.prazo || "";
                if (ctxTit) ctxTit.value = data.tituloContexto || "";
                if (ctxTxt) ctxTxt.value = data.textoContexto || "";
                
                if (data.semestreAtivo) {
                    div.querySelectorAll('.btn-turma-pill').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.nome === data.semestreAtivo);
                    });
                }

                data.questoes.forEach((q, idx) => {
                    const n = idx + 1;
                    const en = document.getElementById(`enunc-gram-${n}`);
                    const a = document.getElementById(`opt-a-${n}`);
                    const b = document.getElementById(`opt-b-${n}`);
                    const c = document.getElementById(`opt-c-${n}`);
                    const cor = document.getElementById(`correct-${n}`);
                    if(en) en.value = q.enunciado;
                    if(a) a.value = q.optA;
                    if(b) b.value = q.optB;
                    if(c) c.value = q.optC;
                    if(cor) cor.value = q.correta;
                });
            }

            if (origemBanco) {
                if (tInput) { tInput.value = dataImportada.titulo; tInput.readOnly = true; tInput.style.background = "#f1f5f9"; }
                if (ctxTit) { ctxTit.value = dataImportada.tituloTextoContexto; ctxTit.readOnly = true; ctxTit.style.background = "#f1f5f9"; }
                if (ctxTxt) { ctxTxt.value = dataImportada.textoContexto; ctxTxt.readOnly = true; ctxTxt.style.background = "#f1f5f9"; }
                if (btnPub) btnPub.innerText = "ENVIAR ATIVIDADE DO BANCO";

            

                // Preenche e Trava Questões e esconde botões de foto
                dataImportada.questoes.forEach((q, idx) => {
                    const n = idx + 1;
                    const en = document.getElementById(`enunc-gram-${n}`);
                    const a = document.getElementById(`opt-a-${n}`);
                    const b = document.getElementById(`opt-b-${n}`);
                    const c = document.getElementById(`opt-c-${n}`);
                    const cor = document.getElementById(`correct-${n}`);
                    const btnFotoQuestao = document.querySelector(`#content-gram-${n} .btn-turma-pill`);
                    
                    if(en) { en.value = q.enunciado; en.readOnly = true; en.style.background = "#f1f5f9"; }
                    if(a) { a.value = q.opcoes.A; a.readOnly = true; a.style.background = "#f1f5f9"; }
                    if(b) { b.value = q.opcoes.B; b.readOnly = true; b.style.background = "#f1f5f9"; }
                    if(c) { c.value = q.opcoes.C; c.readOnly = true; c.style.background = "#f1f5f9"; }
                    if(cor) { cor.value = q.correta; cor.style.pointerEvents = "none"; cor.style.background = "#f1f5f9"; }
                    
                    // Esconde o botão de carregar foto da questão obrigatoriamente
                    if(btnFotoQuestao) btnFotoQuestao.style.display = 'none';

                    if (q.imagem) {
                        document.getElementById(`img-prev-gram-${n}`).src = q.imagem;
                        document.getElementById(`img-wrapper-gram-${n}`).style.display = 'block';
                        const btnDel = document.querySelector(`#img-wrapper-gram-${n} .btn-del-img`);
                        if(btnDel) btnDel.style.display = 'none';
                    }
                });

                // Trava fotos do contexto (Texto Base)
                const btnFotoTexto = document.querySelector('#content-gram-texto .btn-turma-pill');
                if(btnFotoTexto) btnFotoTexto.style.display = 'none';

                if (dataImportada.fotoTextoContexto) {
                    document.getElementById('img-prev-gram-texto').src = dataImportada.fotoTextoContexto;
                    document.getElementById('img-wrapper-gram-texto').style.display = 'block';
                    const btnDelCtx = document.getElementById('img-wrapper-gram-texto').querySelector('.btn-del-img');
                    if(btnDelCtx) btnDelCtx.style.display = 'none';
                }
            } else if (!idEditandoGram) {
                // MODO MANUAL: Se não houver importação pendente (ex: após refresh), limpamos tudo
                if (!dataImportada) {
                    [tInput, ctxTit, ctxTxt, pInput].forEach(el => { 
                        if(el) { el.value = ""; el.readOnly = false; el.style.background = "#f8fafc"; }
                    });
                    for(let i=1; i<=10; i++) {
                        const fields = [`enunc-gram-${i}`, `opt-a-${i}`, `opt-b-${i}`, `opt-c-${i}`];
                        fields.forEach(f => { 
                            const el = document.getElementById(f); 
                            if(el) { el.value = ""; el.readOnly = false; el.style.background = "#f8fafc"; }
                        });
                        const cor = document.getElementById(`correct-${i}`);
                        if(cor) { cor.style.pointerEvents = "auto"; cor.style.background = "#f8fafc"; }
                        window.removerFotoGram(i, false);
                    }
                    window.removerFotoGram('texto', false);
                    if (btnPub) btnPub.innerText = "PUBLICAR ATIVIDADE AGORA";
                }
            }

        } catch (erro) {
            console.error("Erro ao carregar semestres para gramática:", erro);
            div.innerHTML = '<p style="font-size:11px; color:red;">Erro ao carregar turmas.</p>';
        }
    }, 800);

    window.copiarPromptGramatica = function(event) {
    const inputTitulo = document.getElementById('titulo-gram');
    const titulo = inputTitulo.value.trim() || 'My Family';
    const btn = event.currentTarget;
    
    const prompt = "Crie uma atividade.\n\n" +
               "Regras importantes:\n\n" +
               "A atividade deve ter 10 questões.\n\n" +
               "Não use números dentro das frases.\n\n" +
               "Cada questão deve ter 3 alternativas.\n\n" +
               "Uma das três alternativas deve ser claramente correta de acordo com a frase. As outras duas devem ser plausíveis, mas incorretas.\n\n" +
               "A resposta correta deve ser exatamente uma das três alternativas (a, b ou c).\n\n" +
               "Mostre as questões em texto normal.\n\n" +
               "Coloque TODAS as questões juntas dentro de UM ÚNICO bloco de código para que seja possível copiar tudo com um clique.\n\n" +
               "Inclua a numeração das questões.\n\n" +
               "Após cada questão, escreva:\n" +
               "correct answer: seguido APENAS pela letra (a, b ou c).\n\n" +
               "Não escreva explicações.\n\n" +
               "Tema da atividade: [" + titulo + "]\n\n" +
               "Regra de idioma:\n" +
               "Se o tema estiver em inglês, escreva tudo em inglês.\n" +
               "Se o tema estiver em espanhol, escreva tudo em espanhol.\n\n" +
               "Use apenas inglês ou espanhol. Não use português.";

    navigator.clipboard.writeText(prompt).then(() => {
        btn.innerText = 'COPIADO!';
        btn.style.transform = 'scale(0.95)';
        btn.style.opacity = '0.8';
        
        setTimeout(() => {
            btn.style.transform = 'scale(1)';
            btn.style.opacity = '1';
        }, 150);
    });
};

// Lógica de reset visual ao apagar o título
document.addEventListener('input', (e) => {
    if (e.target.id === 'titulo-gram') {
        const btnPrompt = document.getElementById('btn-prompt-gram');
        if (btnPrompt && e.target.value.trim() === "") {
            btnPrompt.innerText = 'PROMPT';
        }
    }
});

window.abrirModalImportacaoComDados = () => {
    let textoAcumulado = "";
    for (let i = 1; i <= 10; i++) {
        const enunc = document.getElementById(`enunc-gram-${i}`)?.value || "";
        const optA = document.getElementById(`opt-a-${i}`)?.value || "";
        const optB = document.getElementById(`opt-b-${i}`)?.value || "";
        const optC = document.getElementById(`opt-c-${i}`)?.value || "";
        const correct = document.getElementById(`correct-${i}`)?.value || "A";

        if (enunc.trim() !== "") {
            textoAcumulado += `${i}) ${enunc}\na) ${optA}\nb) ${optB}\nc) ${optC}\ncorrect answer: ${correct.toLowerCase()}\n\n`;
        }
    }

    // Adiciona a explicação ao final do texto, se existir
    const explicacao = document.getElementById('explicacao-atv-gram')?.value || "";
    if (explicacao.trim() !== "") {
        textoAcumulado += `--- EXPLICAÇÃO ---\n${explicacao}`;
    }

    document.getElementById('texto-importar-gram').value = textoAcumulado.trim();
    document.getElementById('modal-import-gram').style.display = 'flex';
};

window.processarImportacaoGram = () => {
    const texto = document.getElementById('texto-importar-gram').value;
    if(!texto.trim()) return;

    const textoLimpo = texto.replace(/\*/g, '');

    // Tenta capturar a parte da explicação se houver a tag --- EXPLICAÇÃO ---
    const partes = textoLimpo.split(/--- EXPLICAÇÃO ---/i);
    const corpoQuestoes = partes[0];
    const explicacaoExtraida = partes[1] ? partes[1].trim() : "";

    const blocos = corpoQuestoes.split(/\n\s*(?=\d+[\)\.\-\s])|(?<=\n|^)\s*(?=\d+[\)\.\-\s])/).filter(b => b.trim().length > 5);
    
    // Limpar campos antes de importar
    for(let i=1; i<=10; i++) {
        if(document.getElementById(`enunc-gram-${i}`)) document.getElementById(`enunc-gram-${i}`).value = "";
    }

    blocos.forEach((bloco, i) => {
        if(i >= 10) return;
        const num = i + 1;
        const linhas = bloco.split('\n').map(l => l.trim()).filter(l => l !== "");
        if (linhas.length < 2) return;

        let enunciado = linhas[0].replace(/^\d+[\)\.\-\s]+\s*/, '');
        const optA = linhas.find(l => l.toLowerCase().startsWith('a)'))?.replace(/^[a-zA-Z]\)\s*/, '') || "";
        const optB = linhas.find(l => l.toLowerCase().startsWith('b)'))?.replace(/^[a-zA-Z]\)\s*/, '') || "";
        const optC = linhas.find(l => l.toLowerCase().startsWith('c)'))?.replace(/^[a-zA-Z]\)\s*/, '') || "";
        
        let correta = "A";
        const linhaGabarito = linhas.find(l => l.toLowerCase().includes('correct answer') || l.toLowerCase().includes('respuesta correcta'));
        
        if (linhaGabarito) {
            const matchLetra = linhaGabarito.match(/[:\s]+([abcABC])\s*$/);
            if (matchLetra) {
                correta = matchLetra[1].toUpperCase();
            }
        }

        const elEnunc = document.getElementById(`enunc-gram-${num}`);
        const elA = document.getElementById(`opt-a-${num}`);
        const elB = document.getElementById(`opt-b-${num}`);
        const elC = document.getElementById(`opt-c-${num}`);
        const elCorreta = document.getElementById(`correct-${num}`);

        if(elEnunc) elEnunc.value = enunciado;
        if(elA) elA.value = optA;
        if(elB) elB.value = optB;
        if(elC) elC.value = optC;
        if(elCorreta) elCorreta.value = correta;
    });

    // Se encontrou explicação no texto importado, preenche o campo
    if (explicacaoExtraida) {
        const fieldExplicacao = document.getElementById('explicacao-atv-gram');
        if (fieldExplicacao) fieldExplicacao.value = explicacaoExtraida;
    }

    document.getElementById('modal-import-gram').style.display = 'none';
    window.triggerAutoSave();
    window.mostrarToastSucesso("Importação concluída!");
};

    return `
    <style>
        .gramatica-container { width:100%; font-family:'Inter',sans-serif; padding:15px; box-sizing:border-box; }
        .card-gram { background:#fff; border-radius:12px; padding:18px; box-shadow:0 4px 12px rgba(0,0,0,0.05); border:1px solid #eef2f6; }
        .input-premium { width:100%; padding:9px; border:1px solid #e2e8f0; border-radius:8px; font-size:13px; background:#f8fafc; margin-bottom:10px; font-family:inherit; }
        .label-sutil { font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; display:block; margin-bottom:3px; }
        .g-btn-pill { min-width:32px; height:32px; border-radius:8px; border:1px solid #e2e8f0; background:#fff; cursor:pointer; font-weight:700; font-size:11px; color:#64748b; }
        .g-btn-pill.active { background:#003058; color:#fff; border-color:#003058; }
        .btn-texto-apoio { background:#f1f5f9; color:#003058; border:1px dashed #003058; padding:0 10px; width:auto; }
        .btn-turma-pill { padding:6px 12px; border:1px solid #e2e8f0; background:#fff; border-radius:20px; cursor:pointer; font-size:11px; font-weight:700; margin-right:5px; white-space:nowrap; }
        .btn-turma-pill.active { background:#003058; color:#fff; }
        .main-tab-btn { padding:7px 15px; border:none; background:none; cursor:pointer; font-weight:700; color:#64748b; }
        .main-tab-btn.active { color:#003058; border-bottom:3px solid #003058; }
        .btn-publish-gram { background:#003058; color:#fff; border:none; padding:12px; width:100%; border-radius:10px; font-weight:700; cursor:pointer; margin-top:10px; }
        .img-fixed-size { width:120px; height:120px; object-fit:cover; border-radius:8px; border:1px solid #eee; margin-top:10px; display:block; }
        .img-wrapper { position:relative; width:120px; height:120px; margin-top:5px; }
        .btn-del-img { position:absolute; top:-5px; right:-5px; background:#ef4444; color:#fff; border:none; border-radius:50%; width:20px; height:20px; cursor:pointer; z-index:10; display:flex; align-items:center; justify-content:center; }

        .toast-sucesso {
            position: fixed;
            top: 20px;
            right: 20px;
            background: #003058;
            color: white;
            padding: 16px 24px;
            border-radius: 12px;
            box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
            display: flex;
            align-items: center;
            gap: 12px;
            z-index: 10000;
            animation: slideIn 0.5s ease-out;
            font-weight: 600;
        }

        @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        .modal-gram { position:fixed; inset:0; background:rgba(0,48,88,0.4); backdrop-filter:blur(4px); display:none; justify-content:center; align-items:center; z-index:9999; padding:20px; }
        .modal-gram-content { background:#fff; width:100%; max-width:450px; border-radius:20px; padding:25px; position:relative; text-align:center; }
    .spinner {
  width: 16px;
  height: 16px;
  border: 2px solid #fff;
  border-top: 2px solid transparent;
  border-radius: 50%;
  display: inline-block;
  margin-right: 6px;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* --- LOADING ULTRA MODERNO PLATAFOUR --- */
.p4f-loader-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 50vh; /* Ocupa metade da altura da tela */
    width: 100%;
    gap: 30px;
    position: relative;
}

/* O Anel Gradiente */
.p4f-loader-ring {
    width: 120px; /* BEM MAIOR */
    height: 120px;
    border-radius: 50%;
    padding: 6px; /* Espessura do anel */
    background: conic-gradient(#003058 10%, #f1f5f9); /* Gradiente cônico */
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: destination-out;
    mask-composite: exclude;
    animation: p4fSpinModern 1s linear infinite;
    position: relative;
}

/* O Brilho Pulsante Atrás */
.p4f-loader-ring::after {
    content: "";
    position: absolute;
    inset: -10px;
    background: inherit;
    border-radius: inherit;
    filter: blur(15px); /* Desfoque para o efeito de brilho */
    opacity: 0.4;
    animation: p4fPulseGlow 1.8s ease-in-out infinite;
}

/* Texto Moderno */
.p4f-loader-text-modern {
    color: #003058;
    font-size: 18px; /* Maior */
    font-weight: 800; /* Mais negrito */
    letter-spacing: -1px;
    text-transform: uppercase; /* Caixa alta moderna */
    margin: 0;
    animation: p4fPulseText 1.8s ease-in-out infinite;
}

/* Animações */
@keyframes p4fSpinModern {
    to { transform: rotate(360deg); }
}

@keyframes p4fPulseGlow {
    0%, 100% { opacity: 0.4; transform: scale(1); }
    50% { opacity: 0.8; transform: scale(1.05); }
}

@keyframes p4fPulseText {
    0%, 100% { opacity: 1; transform: translateY(0); }
    50% { opacity: 0.7; transform: translateY(3px); }
}
        </style>

    <div class="gramatica-container">
        <div id="modal-alert-gram" class="modal-gram"><div class="modal-gram-content"><div id="alert-icon-gram" style="margin-bottom:10px;"></div><h3 id="alert-title-gram" style="color:#003058"></h3><div id="alert-msg-gram"></div><button class="btn-publish-gram" onclick="window.closeAlertGram()">OK</button></div></div>
        <div id="modal-preview-gram" class="modal-gram" onclick="if(event.target===this)window.closePreviewGram()"><div class="modal-gram-content" style="text-align:left;"><button onclick="window.closePreviewGram()" style="float:right; border:none; background:none; cursor:pointer;">✕</button><div id="modal-preview-content"></div></div></div>
        <div id="modal-confirm-gram" class="modal-gram"><div class="modal-gram-content"><h3 id="confirm-title-gram" style="color:#003058"></h3><p id="confirm-msg-gram"></p><div style="display:flex; gap:10px;"><button class="btn-publish-gram" style="background:#ef4444" onclick="window.pendingConfirmAction()">SIM</button><button class="btn-publish-gram" style="background:#f1f5f9; color:#64748b" onclick="this.closest('.modal-gram').style.display='none'">NÃO</button></div></div></div>

        <div style="display:flex; justify-content:space-between; align-items:center;">
            <h1 style="color:#003058; font-weight:800; margin:0;">GRAMÁTICA</h1>
            <div id="save-status" style="font-size:10px; color:#003058; font-weight:700;"></div>
        </div>

        <div class="main-tabs" style="display:flex; gap:10px; border-bottom:2px solid #e2e8f0; margin:15px 0;">
            <button id="tab-btn-criar" class="main-tab-btn active" onclick="window.switchMainTabGram('criar')">CRIAR</button>
            <button id="tab-btn-enviadas" class="main-tab-btn" onclick="window.switchMainTabGram('enviadas')">ENVIADAS</button>
            <button id="tab-btn-recebidas" class="main-tab-btn" onclick="window.switchMainTabGram('recebidas')">RECEBIDAS</button>
            <button id="tab-btn-pendentes" class="main-tab-btn" onclick="window.switchMainTabGram('pendentes')">PENDENTES</button>
        </div>

        <div id="pane-pendentes" class="tab-pane-gram" style="display:none;"><div id="lista-pendentes-content"></div></div>
        <div id="pane-criar" class="tab-pane-gram" style="display:block;">
            <div class="card-gram">
                <label class="label-sutil">Semestre:</label>
                <div id="turma-pills-gram" style="display:flex; overflow-x:auto; margin-bottom:10px; padding-bottom:5px;"></div>
                <div style="display:flex; gap: 8px; align-items: center; margin-top: 10px;">
                <input type="text" id="titulo-gram" class="input-premium" placeholder="Título da Atividade" style="flex: 1; margin-bottom:0;" oninput="window.triggerAutoSave()" autocomplete="off">
                
                <button id="btn-prompt-gram" onclick="window.copiarPromptGramatica(event)" style="background:#003058; color:#fff; border:none; padding:0 15px; height:38px; border-radius:8px; font-weight:700; cursor:pointer; font-size:11px; transition: all 0.2s ease; outline: none;">PROMPT</button>

                <button onclick="const m = document.getElementById('modal-explicacao-gram'); m.style.display='flex'; setTimeout(()=>document.getElementById('explicacao-atv-gram').focus(),100);" style="background:#eab308; color:#fff; border:none; padding:0 15px; height:38px; border-radius:8px; font-weight:700; cursor:pointer; font-size:11px;">EXPLICAÇÃO</button>

                <button onclick="window.abrirModalImportacaoComDados()" style="background:#10b981; color:#fff; border:none; padding:0 15px; height:38px; border-radius:8px; font-weight:700; cursor:pointer; font-size:11px;">IMPORTAR</button>

                <div id="modal-explicacao-gram" class="modal-gram" style="display:none; position:fixed; inset:0; background:rgba(0,48,88,0.8); z-index:10001; align-items:center; justify-content:center;">
                    <div class="modal-gram-content" style="max-width:500px; width:90%; background:white; padding:25px; border-radius:15px;">
                        <h3 style="color:#003058; margin-top:0; display:flex; align-items:center; gap:10px; justify-content:center;">
                            <i class="fa-solid fa-lightbulb" style="color:#eab308;"></i> Explicação da Atividade
                        </h3>
                        <p style="font-size:12px; color:#64748b; margin-bottom:15px;">O aluno verá este texto ao clicar na lâmpada durante a atividade.</p>
                        <textarea id="explicacao-atv-gram" class="input-premium" style="height:180px; resize:none; border:2px solid #fef08a;" placeholder="Explique os conceitos gramaticais desta atividade..." oninput="window.triggerAutoSave()" autocomplete="off"></textarea>
                        <button class="btn-publish-gram" onclick="document.getElementById('modal-explicacao-gram').style.display='none'" style="margin-top:15px; background:#eab308;">SALVAR EXPLICAÇÃO</button>
                    </div>
                </div>

                <input type="date" id="prazo-gram" class="input-premium" style="width:130px; margin-bottom:0;" onchange="window.triggerAutoSave()" onfocus="this.min = new Date().toISOString().split('T')[0]" autocomplete="off">
            </div>

                <div id="modal-import-gram" class="modal-gram" style="display:none; position:fixed; inset:0; background:rgba(0,48,88,0.8); z-index:10000; align-items:center; justify-content:center;">
                    <div class="modal-gram-content" style="max-width:600px; width:90%; background:white; padding:25px; border-radius:15px; text-align:center;">
                        <h3 style="color:#003058; margin-top:0;">Importar Atividade</h3>
                        <p style="font-size:12px; color:#64748b;">Cole o texto da IA (questões, alternativas e gabarito).</p>
                        <textarea id="texto-importar-gram" class="input-premium" style="height:250px; resize:none; margin-top:10px;" placeholder="Cole o texto aqui..."></textarea>
                        <div style="display:flex; gap:10px; margin-top:15px;">
                            <button class="btn-publish-gram" onclick="window.processarImportacaoGram()" style="margin:0; flex:1;">PROCESSAR AGORA</button>
                            <button class="btn-publish-gram" onclick="document.getElementById('modal-import-gram').style.display='none'" style="margin:0; flex:1; background:#f1f5f9; color:#64748b; border: 1px solid #e2e8f0;">CANCELAR</button>
                        </div>
                    </div>
                </div>
                <div style="margin:10px 0;">
                    <div style="display:flex; gap:5px; overflow-x:auto; padding-bottom:5px;">
                        <button id="btn-gram-texto" class="g-btn-pill btn-texto-apoio active" onclick="window.switchQuestaoGram('texto')">TEXTO</button>
                        ${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button id="btn-gram-${n}" class="g-btn-pill" onclick="window.switchQuestaoGram(${n})">${n}</button>`).join('')}
                    </div>
                </div>
                <div style="background:#fbfcfd; padding:15px; border-radius:12px; border:1px solid #f1f5f9; min-height:200px;">
                    <div id="content-gram-texto" class="g-content-box">
                        <input type="text" id="titulo-contexto-gram" class="input-premium" placeholder="Título do Texto" oninput="window.triggerAutoSave()" autocomplete="off">
<textarea id="texto-contexto-gram" class="input-premium" style="height:100px; resize:none;" placeholder="Texto base..." oninput="window.triggerAutoSave()" autocomplete="off"></textarea>
                        <button class="btn-turma-pill" onclick="document.getElementById('file-gram-texto').click()">FOTO</button>
                        <input type="file" id="file-gram-texto" accept="image/*" style="display:none" onchange="window.handleGrammarImage(this, 'texto')">
                        <div id="img-wrapper-gram-texto" class="img-wrapper" style="display:none;"><button class="btn-del-img" onclick="window.removerFotoGram('texto')">✕</button><img id="img-prev-gram-texto" class="img-fixed-size"></div>
                    </div>
                    ${[1,2,3,4,5,6,7,8,9,10].map(n=>`
                        <div id="content-gram-${n}" class="g-content-box" style="display:none;">
                            <textarea id="enunc-gram-${n}" class="input-premium" placeholder="Questão ${n}..." oninput="window.triggerAutoSave()" autocomplete="off"></textarea>
                            <div style="display: flex; gap: 10px; margin-bottom: 10px;">
    <div style="flex: 1; position: relative;">
        <span style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; font-size: 13px; font-weight: 600;">A</span>
        <input type="text" id="opt-a-${n}" class="input-premium" style="padding-left: 30px; margin-bottom: 0; background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0;" oninput="window.triggerAutoSave()" autocomplete="off">
    </div>
    <div style="flex: 1; position: relative;">
        <span style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; font-size: 13px; font-weight: 600;">B</span>
        <input type="text" id="opt-b-${n}" class="input-premium" style="padding-left: 30px; margin-bottom: 0; background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0;" oninput="window.triggerAutoSave()" autocomplete="off">
    </div>
    <div style="flex: 1; position: relative;">
        <span style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; font-size: 13px; font-weight: 600;">C</span>
        <input type="text" id="opt-c-${n}" class="input-premium" style="padding-left: 30px; margin-bottom: 0; background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0;" oninput="window.triggerAutoSave()" autocomplete="off">
    </div>
</div>
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                                <select id="correct-${n}" class="input-premium" style="width:60px; margin:0;" onchange="window.triggerAutoSave()"><option value="A">A</option><option value="B">B</option><option value="C">C</option></select>
                                <button class="btn-turma-pill" onclick="document.getElementById('file-gram-${n}').click()">FOTO</button>
                                <input type="file" id="file-gram-${n}" accept="image/*" style="display:none" onchange="window.handleGrammarImage(this, ${n})">
                            </div>
                            <div id="img-wrapper-gram-${n}" class="img-wrapper" style="display:none;"><button class="btn-del-img" onclick="window.removerFotoGram(${n})">✕</button><img id="img-prev-gram-${n}" class="img-fixed-size"></div>
                        </div>`).join('')}
                </div>
                <button class="btn-publish-gram" onclick="window.enviarAtividadeGramatica(false)">PUBLICAR ATIVIDADE AGORA</button>
            </div>
        </div>
        <div id="pane-enviadas" class="tab-pane-gram"><div id="lista-enviadas-content"></div></div>
        <div id="pane-recebidas" class="tab-pane-gram"><div id="lista-recebidas-content"></div></div>
    </div>`;
});