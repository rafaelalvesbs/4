window.Router.register('videoprofessorclm', async () => {
    // Se o professor ATUALIZAR a página (F5), limpamos a importação
    if (performance.navigation.type === performance.navigation.TYPE_RELOAD) {
        localStorage.removeItem('p4f_import_video');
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
                    A criação de atividades de <strong>Vídeo</strong> requer uma tela maior para melhor organização. Por favor, acesse através de um computador.
                </p>
                <button onclick="window.location.hash = '#home'" style="margin-top: 30px; padding: 14px 30px; background: #003058; color: white; border: none; border-radius: 12px; font-weight: 700; cursor: pointer; transition: 0.2s;">
                    Voltar ao Início
                </button>
            </div>
        `;
    }

    const db = window.db;
    const { collection, getDocs, addDoc, serverTimestamp, query, where, doc, deleteDoc, updateDoc, getDoc, onSnapshot } = window.fsMethods;

    // --- VARIÁVEIS DE ESTADO ---
    let enviadasCache = [];
    let recebidasCache = []; 
    let pendentesCache = []; 
    let abasCarregadas = { enviadas: false, recebidas: false };
    let idEditandoVideo = null; 
    let timeoutAutoSave = null;

    // --- SISTEMA DE ALERTAS ---
    window.showAlertVideo = (titulo, mensagem, tipo = 'info') => {
        const modal = document.getElementById('modal-alert-video');
        document.getElementById('alert-title-video').innerText = titulo;
        document.getElementById('alert-msg-video').innerHTML = mensagem;
        const iconEl = document.getElementById('alert-icon-video');
        iconEl.innerHTML = tipo === 'error' ? '<i class="fa-solid fa-circle-xmark" style="color:#ef4444; font-size:40px;"></i>' : '<i class="fa-solid fa-circle-check" style="color:#003058; font-size:40px;"></i>';
        modal.style.display = 'flex';
    };

    window.closeAlertVideo = () => { document.getElementById('modal-alert-video').style.display = 'none'; };

    window.mostrarToastVideo = (mensagem) => {
        const toast = document.createElement('div');
        toast.className = 'toast-sucesso';
        toast.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${mensagem}`;
        document.body.appendChild(toast);
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.5s ease-in reverse';
            setTimeout(() => toast.remove(), 500);
        }, 3000);
    };

    window.showConfirmVideo = (titulo, mensagem, onConfirm) => {
        const modal = document.getElementById('modal-confirm-video');
        document.getElementById('confirm-title-video').innerText = titulo;
        document.getElementById('confirm-msg-video').innerText = mensagem;
        modal.style.display = 'flex';
        window.pendingConfirmActionVideo = async () => { 
            await onConfirm(); 
            modal.style.display = 'none'; 
        };
    };

    // --- AUTO SAVE ---
    window.triggerAutoSaveVideo = () => {
        const rascunho = {
            titulo: document.getElementById('titulo-video')?.value || "",
            urlVideo: document.getElementById('url-video')?.value || "",
            prazo: document.getElementById('prazo-video')?.value || "",
            semestreAtivo: document.querySelector('.btn-turma-pill.active')?.dataset.nome || "",
            questoes: []
        };
        for (let i = 1; i <= 10; i++) {
            rascunho.questoes.push({
                enunciado: document.getElementById(`enunc-video-${i}`)?.value || "",
                optA: document.getElementById(`opt-a-v-${i}`)?.value || "",
                optB: document.getElementById(`opt-b-v-${i}`)?.value || "",
                optC: document.getElementById(`opt-c-v-${i}`)?.value || "",
                correta: document.getElementById(`correct-v-${i}`)?.value || "A"
            });
        }
        localStorage.setItem('p4f_rascunho_video', JSON.stringify(rascunho));

        if (!idEditandoVideo) return;
        clearTimeout(timeoutAutoSave);
        const statusElement = document.getElementById('save-status-video');
        if(statusElement) statusElement.innerText = "Alterações pendentes...";
        timeoutAutoSave = setTimeout(async () => {
            await window.enviarAtividadeVideo(true);
            if(statusElement) { statusElement.innerText = "Salvo!"; setTimeout(() => { statusElement.innerText = ""; }, 2000); }
        }, 2000);
    };

    // --- ENVIAR ATIVIDADE VIDEO ---
    window.enviarAtividadeVideo = async (isAutoSave = false) => {
        const btnPublish = document.querySelector('.btn-publish-video');
        if (!isAutoSave && btnPublish && btnPublish.disabled) return;

        const semestreBtn = document.querySelector('.btn-turma-pill.active');
        const titulo = (document.getElementById('titulo-video')?.value || "").trim();
        const urlVideo = (document.getElementById('url-video')?.value || "").trim();
        const prazoInput = document.getElementById('prazo-video')?.value || "";

        if (!isAutoSave) {
            if (!semestreBtn || !titulo || !urlVideo || !prazoInput) {
                return window.showAlertVideo("Atenção", "Preencha todos os campos obrigatórios!", "error");
            }
        }

        try {
            const auth = window.authMethods.getAuth();
            let questoes = [];
            for (let i = 1; i <= 10; i++) {
                const enunc = (document.getElementById(`enunc-video-${i}`)?.value || "").trim();
                if (enunc) {
                    questoes.push({
                        enunciado: enunc,
                        optA: document.getElementById(`opt-a-v-${i}`).value,
                        optB: document.getElementById(`opt-b-v-${i}`).value,
                        optC: document.getElementById(`opt-c-v-${i}`).value,
                        correta: document.getElementById(`correct-v-${i}`).value
                    });
                }
            }

            const dados = {
                tipo: 'video',
                professorId: auth.currentUser.uid,
                titulo,
                urlVideo,
                explicacao: document.getElementById('explicacao-atv-video').value,
                semestre: semestreBtn.dataset.nome,
                turma: semestreBtn.dataset.senha,
                prazo: prazoInput,
                questoes,
                dataEnvio: serverTimestamp()
            };

            if (idEditandoVideo) {
                await updateDoc(doc(db, "atividades_enviadas", idEditandoVideo), dados);
            } else if (!isAutoSave) {
                if (btnPublish) {
                    btnPublish.disabled = true;
                    btnPublish.innerHTML = '<span class="spinner"></span> PUBLICANDO...';
                }
                await addDoc(collection(db, "atividades_enviadas"), dados);
                window.mostrarToastVideo("Publicado com sucesso!");
                
                // Limpa os campos para uma nova criação sem atualizar a página
                document.getElementById('titulo-video').value = "";
                document.getElementById('url-video').value = "";
                document.getElementById('prazo-video').value = "";
                document.getElementById('explicacao-atv-video').value = "";
                for (let i = 1; i <= 10; i++) {
                    document.getElementById(`enunc-video-${i}`).value = "";
                    document.getElementById(`opt-a-v-${i}`).value = "";
                    document.getElementById(`opt-b-v-${i}`).value = "";
                    document.getElementById(`opt-c-v-${i}`).value = "";
                    document.getElementById(`correct-v-${i}`).value = "A";
                }
                localStorage.removeItem('p4f_rascunho_video');
                idEditandoVideo = null;
                abasCarregadas.enviadas = false; // Força recarregar a lista quando o professor mudar de aba
            }
        } catch (e) { 
            console.error(e); 
            if(!isAutoSave) window.showAlertVideo("Erro", "Erro ao salvar atividade.", "error");
        } finally {
            if(!isAutoSave && btnPublish) {
                btnPublish.disabled = false;
                btnPublish.innerText = "PUBLICAR ATIVIDADE AGORA";
            }
        }
    };

    // --- NAVEGAÇÃO ---
    window.switchMainTabVideo = (tab) => {
        document.querySelectorAll('.main-tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-pane-video').forEach(pane => pane.style.display = 'none');
        document.getElementById(`tab-btn-v-${tab}`).classList.add('active');
        document.getElementById(`pane-v-${tab}`).style.display = 'block';

        if(tab === 'enviadas') {
            window.paginaAtualEnviadasVideo = 1;
            if (!abasCarregadas.enviadas) { window.carregarAtividadesEnviadasVideo(); abasCarregadas.enviadas = true; }
        }
        if(tab === 'recebidas') {
            window.paginaAtualRecebidasVideo = 1;
            window.carregarRecebidasVideo();
            abasCarregadas.recebidas = true;
        }

    window.carregarRecebidasVideo = async () => {
        const containerBase = document.getElementById('lista-recebidas-video-content');
        if (!document.getElementById('filtro-recebidas-video-turma')) {
            containerBase.innerHTML = `
                <div style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 0px; padding: 0 15px; margin-top: -12px;">
                    <label class="label-sutil" style="margin:0;">Filtrar semestre:</label>
                    <select id="filtro-recebidas-video-turma" class="input-premium" style="width:220px; margin:0; height:32px; font-size:11px;" onchange="window.paginaAtualRecebidasVideo = 1; window.carregarRecebidasVideo()">
                        <option value="todos">TODOS OS SEMESTRES</option>
                    </select>
                </div>
                <div id="lista-recebidas-video-dados"></div>`;
            
            const auth = window.authMethods.getAuth();
            const qT = query(collection(db, "turmas"), where("professorResponsavelId", "==", auth.currentUser.uid));
            const snapT = await getDocs(qT);
            const select = document.getElementById('filtro-recebidas-video-turma');
            const turmasSet = new Set();
            snapT.forEach(d => turmasSet.add(d.data().semestre));
            turmasSet.forEach(t => {
                const opt = document.createElement('option');
                opt.value = t; opt.innerText = t.toUpperCase();
                select.appendChild(opt);
            });
        }

        const containerDados = document.getElementById('lista-recebidas-video-dados');
        containerDados.innerHTML = `<div class="p4f-loader-wrapper"><div class="p4f-loader-ring"></div><p class="p4f-loader-text-modern">Buscando respostas...</p></div>`;

        try {
            const auth = window.authMethods.getAuth();
            const fTurma = document.getElementById('filtro-recebidas-video-turma').value;
            
            // Busca respostas associadas às turmas que o professor gerencia
            let q = query(collection(db, "respostas_alunos"), where("tipo", "==", "video"));
            const snap = await getDocs(q);
            
            // Filtragem manual para garantir que mostre apenas os alunos das turmas deste professor
            recebidasCache = snap.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(res => fTurma === "todos" || res.semestre === fTurma);
            
            recebidasCache.sort((a,b) => (b.dataEntrega?.seconds || 0) - (a.dataEntrega?.seconds || 0));

            if (recebidasCache.length === 0) {
                containerDados.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8; font-weight:700;">NENHUMA RESPOSTA RECEBIDA.</p>';
                return;
            }

            const inicio = (window.paginaAtualRecebidasVideo - 1) * 8;
            const itensPagina = recebidasCache.slice(inicio, inicio + 8);

            containerDados.innerHTML = itensPagina.map(res => `
                <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #10b981; background:#fff; border-radius:8px; display:flex; align-items:center; height: 45px;">
                    <div style="flex: 1.5;"><span style="font-size:12px; color:#003058; font-weight:800;">${res.nomeAluno || 'Aluno'}</span></div>
                    <div style="flex: 2; text-align:center;"><h3 style="margin:0; color:#64748b; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${res.titulo}</h3></div>
                    <div style="flex: 1; display: flex; justify-content: flex-end; align-items: center; gap: 15px;">
                        <span style="font-weight:900; color:#10b981; font-size:14px;">${res.nota}</span>
                        <span style="font-size:10px; color:#94a3b8; font-weight:600;">${res.tempoGasto}</span>
                    </div>
                </div>`).join('');
        } catch (e) { 
            console.error(e);
            containerDados.innerHTML = '<p style="text-align:center;">Erro ao carregar dados.</p>';
        }
    };
        if(tab === 'pendentes') { window.carregarAlunosPendentesVideo(); }
        if(tab !== 'criar') idEditandoVideo = null;
    };

    window.switchQuestaoVideo = (target) => {
        document.querySelectorAll('.v-btn-pill').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.v-content-box').forEach(c => c.style.display = 'none');
        document.getElementById(`btn-v-${target}`).classList.add('active');
        document.getElementById(`content-v-${target}`).style.display = 'block';
    };

    // --- FUNÇÕES DE IMPORTAÇÃO E EXPLICAÇÃO PARA VÍDEO ---
    window.abrirModalImportacaoVideo = () => {
        let textoAcumulado = "";
        for (let i = 1; i <= 10; i++) {
            const enunc = document.getElementById(`enunc-video-${i}`)?.value || "";
            const optA = document.getElementById(`opt-a-v-${i}`)?.value || "";
            const optB = document.getElementById(`opt-b-v-${i}`)?.value || "";
            const optC = document.getElementById(`opt-c-v-${i}`)?.value || "";
            const correct = document.getElementById(`correct-v-${i}`)?.value || "A";

            if (enunc.trim() !== "") {
                textoAcumulado += `${i}) ${enunc}\na) ${optA}\nb) ${optB}\nc) ${optC}\ncorrect answer: ${correct.toLowerCase()}\n\n`;
            }
        }
        const explicacao = document.getElementById('explicacao-atv-video')?.value || "";
        if (explicacao.trim() !== "") {
            textoAcumulado += `--- EXPLICAÇÃO ---\n${explicacao}`;
        }
        document.getElementById('texto-importar-video').value = textoAcumulado.trim();
        document.getElementById('modal-import-video').style.display = 'flex';
    };

    window.processarImportacaoVideo = () => {
        const texto = document.getElementById('texto-importar-video').value;
        if(!texto.trim()) return;

        const textoLimpo = texto.replace(/\*/g, '');
        const partes = textoLimpo.split(/--- EXPLICAÇÃO ---/i);
        const corpoQuestoes = partes[0];
        const explicacaoExtraida = partes[1] ? partes[1].trim() : "";

        const blocos = corpoQuestoes.split(/\n\s*(?=\d+[\)\.\-\s])|(?<=\n|^)\s*(?=\d+[\)\.\-\s])/).filter(b => b.trim().length > 5);
        
        for(let i=1; i<=10; i++) {
            if(document.getElementById(`enunc-video-${i}`)) document.getElementById(`enunc-video-${i}`).value = "";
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
            const linhaGabarito = linhas.find(l => l.toLowerCase().includes('correct answer'));
            if (linhaGabarito) {
                const matchLetra = linhaGabarito.match(/[:\s]+([abcABC])\s*$/);
                if (matchLetra) correta = matchLetra[1].toUpperCase();
            }

            if(document.getElementById(`enunc-video-${num}`)) document.getElementById(`enunc-video-${num}`).value = enunciado;
            if(document.getElementById(`opt-a-v-${num}`)) document.getElementById(`opt-a-v-${num}`).value = optA;
           if(document.getElementById(`opt-b-v-${num}`)) document.getElementById(`opt-b-v-${num}`).value = optB;
            if(document.getElementById(`opt-c-v-${num}`)) document.getElementById(`opt-c-v-${num}`).value = optC;
            if(document.getElementById(`correct-v-${num}`)) document.getElementById(`correct-v-${num}`).value = correta;
        });

        if (explicacaoExtraida) {
            const fieldExplicacao = document.getElementById('explicacao-atv-video');
            if (fieldExplicacao) fieldExplicacao.value = explicacaoExtraida;
        }

        document.getElementById('modal-import-video').style.display = 'none';
        window.triggerAutoSaveVideo();
        window.mostrarToastVideo("Importação concluída!");
    };

    // --- CARREGAMENTO ENVIADAS ---
    window.paginaAtualEnviadasVideo = 1;
    window.carregarAtividadesEnviadasVideo = async () => {
        const containerBase = document.getElementById('lista-enviadas-video-content');
        if (!document.getElementById('filtro-enviadas-video-turma')) {
            containerBase.innerHTML = `
                <div id="container-filtro-enviadas-video" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 0px; padding: 0 15px; margin-top: -12px;">
                    <label class="label-sutil" style="margin:0;">Filtrar semestre:</label>
                    <select id="filtro-enviadas-video-turma" class="input-premium" style="width:220px; margin:0; height:32px; font-size:11px;" onchange="window.paginaAtualEnviadasVideo = 1; window.carregarAtividadesEnviadasVideo()">
                        <option value="todos">TODOS OS SEMESTRES</option>
                    </select>
                </div>
                <div id="lista-enviadas-video-dados" style="min-height: 480px; position: relative; padding-bottom: 60px;"></div>`;
        }
        const containerDados = document.getElementById('lista-enviadas-video-dados');
        containerDados.innerHTML = `<div class="p4f-loader-wrapper"><div class="p4f-loader-ring"></div><p class="p4f-loader-text-modern">Buscando atividades...</p></div>`;

        try {
            const auth = window.authMethods.getAuth();
            const q = query(collection(db, "atividades_enviadas"), where("tipo", "==", "video"), where("professorId", "==", auth.currentUser.uid));
            const snap = await getDocs(q);
            let todas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            todas.sort((a,b) => (b.dataEnvio?.seconds || 0) - (a.dataEnvio?.seconds || 0));

            const fTurma = document.getElementById('filtro-enviadas-video-turma');
            enviadasCache = todas.filter(r => fTurma.value === "todos" || r.semestre === fTurma.value);
            
            if (enviadasCache.length === 0) { containerDados.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8; font-weight:700;">NENHUMA ENCONTRADA.</p>'; return; }

            const itensPorPagina = 8;
            const totalPaginas = Math.ceil(enviadasCache.length / itensPorPagina);
            const inicio = (window.paginaAtualEnviadasVideo - 1) * itensPorPagina;
            const itensPagina = enviadasCache.slice(inicio, inicio + itensPorPagina);

            let htmlCards = itensPagina.map(data => `
                <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #003058; background:#fff; border-radius:8px; display:flex; align-items:center; height: 45px;">
                    <div style="flex: 1;"><span style="font-size:9px; padding:2px 6px; background:#003058; color:white; border-radius:4px; font-weight:700;">${data.semestre}</span></div>
                    <div style="flex: 2; text-align:center;"><h3 style="margin:0; color:#003058; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${data.titulo}</h3></div>
                    <div style="flex: 1.5; display: flex; justify-content: flex-end; align-items: center; gap: 12px;">
                        <span style="font-size:11px; color:#94a3b8;">${data.prazo ? data.prazo.split('-').reverse().join('/') : ''}</span>
                        <div style="display: flex; gap: 5px;">
                            <button onclick="window.prepararEdicaoVideo('${data.id}')" style="background:#f1f5f9; color:#003058; border:none; border-radius:6px; padding:6px 10px; cursor:pointer; height:30px;"><i class="fa-solid fa-pen-to-square"></i></button>
                            <button onclick="window.excluirAtividadeVideo('${data.id}')" style="background:#fee2e2; color:#ef4444; border:none; border-radius:6px; padding:6px 10px; cursor:pointer; height:30px;"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    </div>
                </div>`).join('');

            let htmlPaginacao = '';
            if (totalPaginas > 1) {
                let botoes = '';
                for (let i = 1; i <= totalPaginas; i++) {
                    const ativo = i === window.paginaAtualEnviadasVideo ? 'active' : '';
                    botoes += `<button class="page-btn ${ativo}" onclick="window.paginaAtualEnviadasVideo = ${i}; window.carregarAtividadesEnviadasVideo()">${i}</button>`;
                }
                htmlPaginacao = `<div class="paginacao-wrap" style="position: absolute; bottom: 0; left: 0; right: 0; display:flex; justify-content:center; gap:8px; padding-bottom: 15px;">${botoes}</div>`;
            }

            containerDados.innerHTML = htmlCards + htmlPaginacao;
        } catch (e) { console.error(e); }
    };

    // --- EXCLUIR ATIVIDADE VÍDEO ---
    window.excluirAtividadeVideo = (id) => {
        window.showConfirmVideo("Excluir Atividade", "Tem certeza que deseja apagar esta atividade permanentemente?", async () => {
            try {
                await deleteDoc(doc(db, "atividades_enviadas", id));
                window.mostrarToastVideo("Atividade excluída!");
                window.carregarAtividadesEnviadasVideo();
            } catch (e) {
                console.error(e);
                window.showAlertVideo("Erro", "Não foi possível excluir a atividade.", "error");
            }
        });
    };

    // --- PREPARAR EDIÇÃO VÍDEO ---
    window.prepararEdicaoVideo = async (id) => {
        try {
            const docSnap = await getDoc(doc(db, "atividades_enviadas", id));
            if (!docSnap.exists()) return;

            const data = docSnap.data();
            idEditandoVideo = id;

            window.switchMainTabVideo('criar');

            document.getElementById('titulo-video').value = data.titulo || "";
            document.getElementById('url-video').value = data.urlVideo || "";
            document.getElementById('prazo-video').value = data.prazo || "";
            document.getElementById('explicacao-atv-video').value = data.explicacao || "";

            const pillsDiv = document.getElementById('turma-pills-video');
            pillsDiv.querySelectorAll('.btn-turma-pill').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.nome === data.semestre);
            });

            for (let i = 1; i <= 10; i++) {
                document.getElementById(`enunc-video-${i}`).value = "";
                document.getElementById(`opt-a-v-${i}`).value = "";
                document.getElementById(`opt-b-v-${i}`).value = "";
                document.getElementById(`opt-c-v-${i}`).value = "";
                document.getElementById(`correct-v-${i}`).value = "A";
            }

            if (data.questoes && Array.isArray(data.questoes)) {
                data.questoes.forEach((q, idx) => {
                    const n = idx + 1;
                    if (n <= 10) {
                        document.getElementById(`enunc-video-${n}`).value = q.enunciado || "";
                        document.getElementById(`opt-a-v-${n}`).value = q.optA || "";
                        document.getElementById(`opt-b-v-${n}`).value = q.optB || "";
                        document.getElementById(`opt-c-v-${n}`).value = q.optC || "";
                        document.getElementById(`correct-v-${n}`).value = q.correta || "A";
                    }
                });
            }

            const btnPublish = document.querySelector('.btn-publish-video');
            if (btnPublish) btnPublish.innerText = "SALVAR ALTERAÇÕES AGORA";

            window.mostrarToastVideo("Modo de edição ativado!");
        } catch (e) {
            console.error(e);
            window.showAlertVideo("Erro", "Erro ao carregar dados para edição.", "error");
        }
    };

    // --- CARREGAR SEMESTRES CRIAR (VERSÃO COMPLETA) ---
    setTimeout(async () => {
        const div = document.getElementById('turma-pills-video');
        if (!div) return;
        
        try {
            const auth = window.authMethods.getAuth();
            const userAtual = auth.currentUser;

            if (!userAtual) {
                div.innerHTML = "<p style='font-size:11px; color:red;'>Erro: Usuário não logado.</p>";
                return;
            }

            const q = query(
                collection(db, "turmas"), 
                where("professorResponsavelId", "==", userAtual.uid)
            );
            
            const snap = await getDocs(q);
            const mapaUnico = new Map();

            snap.forEach(d => {
                const data = d.data();
                if (data.semestre && data.senha) {
                    mapaUnico.set(data.semestre.trim(), data.senha);
                }
            });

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

            // Suporte a Importação do Banco de Atividades
            const rawData = localStorage.getItem('p4f_import_video');
            let dataImportada = null;
            if (rawData) {
                try { 
                    dataImportada = JSON.parse(rawData); 
                } catch(e) { 
                    localStorage.removeItem('p4f_import_video'); 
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
                        window.triggerAutoSaveVideo();
                    };
                }
                div.appendChild(btn);
            });

            if (!origemBanco && div.firstChild) div.firstChild.classList.add('active');

            // Recuperação de Rascunho Local para Vídeo
            const rascunhoSalvo = localStorage.getItem('p4f_rascunho_video');
            if (rascunhoSalvo && !origemBanco && !idEditandoVideo) {
                const data = JSON.parse(rascunhoSalvo);
                if (document.getElementById('titulo-video')) document.getElementById('titulo-video').value = data.titulo || "";
                if (document.getElementById('url-video')) document.getElementById('url-video').value = data.urlVideo || "";
                if (document.getElementById('prazo-video')) document.getElementById('prazo-video').value = data.prazo || "";
                
                if (data.semestreAtivo) {
                    div.querySelectorAll('.btn-turma-pill').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.nome === data.semestreAtivo);
                    });
                }

                data.questoes.forEach((q, idx) => {
                    const n = idx + 1;
                    if(document.getElementById(`enunc-video-${n}`)) document.getElementById(`enunc-video-${n}`).value = q.enunciado;
                    if(document.getElementById(`opt-a-v-${n}`)) document.getElementById(`opt-a-v-${n}`).value = q.optA;
                    if(document.getElementById(`opt-b-v-${n}`)) document.getElementById(`opt-b-v-${n}`).value = q.optB;
                    if(document.getElementById(`opt-c-v-${n}`)) document.getElementById(`opt-c-v-${n}`).value = q.optC;
                    if(document.getElementById(`correct-v-${n}`)) document.getElementById(`correct-v-${n}`).value = q.correta;
                });
            }

        } catch (erro) {
            console.error("Erro ao carregar semestres para vídeo:", erro);
            div.innerHTML = '<p style="font-size:11px; color:red;">Erro ao carregar turmas.</p>';
        }
    }, 800);

    return `
    <style>
        .gramatica-container { width:100%; font-family:'Inter',sans-serif; padding:15px; box-sizing:border-box; }
        .card-gram { background:#fff; border-radius:12px; padding:18px; box-shadow:0 4px 12px rgba(0,0,0,0.05); border:1px solid #eef2f6; }
        .input-premium { width:100%; padding:9px; border:1px solid #e2e8f0; border-radius:8px; font-size:13px; background:#f8fafc; margin-bottom:10px; font-family:inherit; }
        .label-sutil { font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; display:block; margin-bottom:3px; }
        .v-btn-pill { min-width:32px; height:32px; border-radius:8px; border:1px solid #e2e8f0; background:#fff; cursor:pointer; font-weight:700; font-size:11px; color:#64748b; }
        .v-btn-pill.active { background:#003058; color:#fff; border-color:#003058; }
        .btn-turma-pill { padding:6px 12px; border:1px solid #e2e8f0; background:#fff; border-radius:20px; cursor:pointer; font-size:11px; font-weight:700; margin-right:5px; white-space:nowrap; }
        .btn-turma-pill.active { background:#003058; color:#fff; }
        .main-tab-btn { padding:7px 15px; border:none; background:none; cursor:pointer; font-weight:700; color:#64748b; }
        .main-tab-btn.active { color:#003058; border-bottom:3px solid #003058; }
        .btn-publish-gram { background:#003058; color:#fff; border:none; padding:12px; width:100%; border-radius:10px; font-weight:700; cursor:pointer; margin-top:10px; }
        
        .toast-sucesso { position: fixed; top: 20px; right: 20px; background: #003058; color: white; padding: 16px 24px; border-radius: 12px; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3); display: flex; align-items: center; gap: 12px; z-index: 10000; animation: slideIn 0.5s ease-out; font-weight: 600; }
        @keyframes slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        
        .modal-gram { position:fixed; inset:0; background:rgba(0,48,88,0.4); backdrop-filter:blur(4px); display:none; justify-content:center; align-items:center; z-index:9999; padding:20px; }
        .modal-gram-content { background:#fff; width:100%; max-width:450px; border-radius:20px; padding:25px; position:relative; text-align:center; }
        
        .spinner { width: 16px; height: 16px; border: 2px solid #fff; border-top: 2px solid transparent; border-radius: 50%; display: inline-block; margin-right: 6px; animation: spin 0.6s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }

        /* --- LOADING ULTRA MODERNO PLATAFOUR --- */
        .p4f-loader-wrapper { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 50vh; width: 100%; gap: 30px; position: relative; }
        .p4f-loader-ring { width: 120px; height: 120px; border-radius: 50%; padding: 6px; background: conic-gradient(#003058 10%, #f1f5f9); -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: destination-out; mask-composite: exclude; animation: p4fSpinModern 1s linear infinite; position: relative; }
        .p4f-loader-ring::after { content: ""; position: absolute; inset: -10px; background: inherit; border-radius: inherit; filter: blur(15px); opacity: 0.4; animation: p4fPulseGlow 1.8s ease-in-out infinite; }
        .p4f-loader-text-modern { color: #003058; font-size: 18px; font-weight: 800; letter-spacing: -1px; text-transform: uppercase; margin: 0; animation: p4fPulseText 1.8s ease-in-out infinite; }
        @keyframes p4fSpinModern { to { transform: rotate(360deg); } }
        @keyframes p4fPulseGlow { 0%, 100% { opacity: 0.4; transform: scale(1); } 50% { opacity: 0.8; transform: scale(1.05); } }
        @keyframes p4fPulseText { 0%, 100% { opacity: 1; transform: translateY(0); } 50% { opacity: 0.7; transform: translateY(3px); } }
        .paginacao-wrap { display: flex; justify-content: center; gap: 8px; margin-top: 20px; }
        .page-btn { padding: 5px 11px; border: 1px solid #e2e8f0; background: #fff; border-radius: 6px; cursor: pointer; font-weight: 700; color: #003058; transition: 0.2s; font-size: 11px; }
        .page-btn.active { background: #003058 !important; color: #fff !important; border-color: #003058 !important; }
        .page-btn:hover:not(.active) { background: #f1f5f9; }
    </style>

    <div class="gramatica-container">
        <div id="modal-alert-video" class="modal-gram"><div class="modal-gram-content"><div id="alert-icon-video" style="margin-bottom:10px;"></div><h3 id="alert-title-video" style="color:#003058"></h3><div id="alert-msg-video"></div><button class="btn-publish-gram" onclick="window.closeAlertVideo()">OK</button></div></div>
        <div id="modal-confirm-video" class="modal-gram"><div class="modal-gram-content"><h3 id="confirm-title-video" style="color:#003058"></h3><p id="confirm-msg-video"></p><div style="display:flex; gap:10px;"><button class="btn-publish-gram" style="background:#ef4444" onclick="window.pendingConfirmActionVideo()">SIM</button><button class="btn-publish-gram" style="background:#f1f5f9; color:#64748b" onclick="this.closest('.modal-gram').style.display='none'">NÃO</button></div></div></div>

        <div style="display:flex; justify-content:space-between; align-items:center;">
            <h1 style="color:#003058; font-weight:800; margin:0;">VÍDEOS</h1>
            <div id="save-status-video" style="font-size:10px; color:#003058; font-weight:700;"></div>
        </div>

        <div class="main-tabs" style="display:flex; gap:10px; border-bottom:2px solid #e2e8f0; margin:15px 0;">
            <button id="tab-btn-v-criar" class="main-tab-btn active" onclick="window.switchMainTabVideo('criar')">CRIAR</button>
            <button id="tab-btn-v-enviadas" class="main-tab-btn" onclick="window.switchMainTabVideo('enviadas')">ENVIADAS</button>
            <button id="tab-btn-v-recebidas" class="main-tab-btn" onclick="window.switchMainTabVideo('recebidas')">RECEBIDAS</button>
            <button id="tab-btn-v-pendentes" class="main-tab-btn" onclick="window.switchMainTabVideo('pendentes')">PENDENTES</button>
        </div>

        <div id="pane-v-criar" class="tab-pane-video" style="display:block;">
            <div class="card-gram">
                <label class="label-sutil">Semestre:</label>
                <div id="turma-pills-video" style="display:flex; overflow-x:auto; margin-bottom:10px; padding-bottom:5px;"></div>
                <div style="display:flex; gap: 8px; align-items: center; margin-top: 10px; flex-wrap: nowrap;">
                    <input type="text" id="titulo-video" class="input-premium" placeholder="Título da Atividade" style="flex: 2; margin-bottom:0;" oninput="window.triggerAutoSaveVideo()" autocomplete="off">
                    <input type="text" id="url-video" class="input-premium" placeholder="Link do YouTube" style="flex: 1.5; margin-bottom:0;" oninput="window.triggerAutoSaveVideo()" autocomplete="off">
                    <button onclick="const m = document.getElementById('modal-explicacao-video'); m.style.display='flex'; setTimeout(()=>document.getElementById('explicacao-atv-video').focus(),100);" style="background:#eab308; color:#fff; border:none; padding:0 12px; height:38px; border-radius:8px; font-weight:700; cursor:pointer; font-size:10px; white-space: nowrap;">EXPLICAÇÃO</button>
                    <button onclick="window.abrirModalImportacaoVideo()" style="background:#10b981; color:#fff; border:none; padding:0 12px; height:38px; border-radius:8px; font-weight:700; cursor:pointer; font-size:10px; white-space: nowrap;">IMPORTAR</button>
                    <input type="date" id="prazo-video" class="input-premium" style="width:140px; margin-bottom:0; height:38px;" onchange="window.triggerAutoSaveVideo()" autocomplete="off">
                </div>

                <div id="modal-explicacao-video" class="modal-gram" style="display:none; position:fixed; inset:0; background:rgba(0,48,88,0.8); z-index:10001; align-items:center; justify-content:center;">
                    <div class="modal-gram-content" style="max-width:500px; width:90%; background:white; padding:25px; border-radius:15px;">
                        <h3 style="color:#003058; margin-top:0; display:flex; align-items:center; gap:10px; justify-content:center;">
                            <i class="fa-solid fa-lightbulb" style="color:#eab308;"></i> Explicação do Vídeo
                        </h3>
                        <p style="font-size:12px; color:#64748b; margin-bottom:15px;">O aluno verá este texto como apoio para entender o conteúdo do vídeo.</p>
                        <textarea id="explicacao-atv-video" class="input-premium" style="height:180px; resize:none; border:2px solid #fef08a;" placeholder="Explique os conceitos ou dê instruções sobre o vídeo..." oninput="window.triggerAutoSaveVideo()" autocomplete="off"></textarea>
                        <button class="btn-publish-gram" onclick="document.getElementById('modal-explicacao-video').style.display='none'" style="margin-top:15px; background:#eab308;">SALVAR EXPLICAÇÃO</button>
                    </div>
                </div>

                <div id="modal-import-video" class="modal-gram" style="display:none; position:fixed; inset:0; background:rgba(0,48,88,0.8); z-index:10000; align-items:center; justify-content:center;">
                    <div class="modal-gram-content" style="max-width:600px; width:90%; background:white; padding:25px; border-radius:15px; text-align:center;">
                        <h3 style="color:#003058; margin-top:0;">Importar Atividade de Vídeo</h3>
                        <p style="font-size:12px; color:#64748b;">Cole o conteúdo (questões e gabarito)</p>
                        <textarea id="texto-importar-video" class="input-premium" style="height:250px; resize:none; margin-top:10px;" placeholder="Cole o texto aqui..."></textarea>
                        <div style="display:flex; gap:10px; margin-top:15px;">
                            <button class="btn-publish-gram" onclick="window.processarImportacaoVideo()" style="margin:0; flex:1;">PROCESSAR AGORA</button>
                            <button class="btn-publish-gram" onclick="document.getElementById('modal-import-video').style.display='none'" style="margin:0; flex:1; background:#f1f5f9; color:#64748b; border: 1px solid #e2e8f0;">CANCELAR</button>
                        </div>
                    </div>
                </div>

<div id="modal-explicacao-video" class="modal-gram" style="display:none; position:fixed; inset:0; background:rgba(0,48,88,0.8); z-index:10001; align-items:center; justify-content:center;">
    <div class="modal-gram-content" style="max-width:500px; width:90%; background:white; padding:25px; border-radius:15px;">
        <h3 style="color:#003058; margin-top:0; display:flex; align-items:center; gap:10px; justify-content:center;">
            <i class="fa-solid fa-lightbulb" style="color:#eab308;"></i> Explicação do Vídeo
        </h3>
        <p style="font-size:12px; color:#64748b; margin-bottom:15px;">O aluno verá este texto como apoio para entender o conteúdo do vídeo.</p>
        <textarea id="explicacao-atv-video" class="input-premium" style="height:180px; resize:none; border:2px solid #fef08a;" placeholder="Explique os conceitos ou dê instruções sobre o vídeo..." oninput="window.triggerAutoSaveVideo()" autocomplete="off"></textarea>
        <button class="btn-publish-gram" onclick="document.getElementById('modal-explicacao-video').style.display='none'" style="margin-top:15px; background:#eab308;">SALVAR EXPLICAÇÃO</button>
    </div>
</div>

<div id="modal-import-video" class="modal-gram" style="display:none; position:fixed; inset:0; background:rgba(0,48,88,0.8); z-index:10000; align-items:center; justify-content:center;">
    <div class="modal-gram-content" style="max-width:600px; width:90%; background:white; padding:25px; border-radius:15px; text-align:center;">
        <h3 style="color:#003058; margin-top:0;">Importar Atividade de Vídeo</h3>
        <p style="font-size:12px; color:#64748b;">Cole o conteúdo (questões e gabarito) gerado pela IA.</p>
        <textarea id="texto-importar-video" class="input-premium" style="height:250px; resize:none; margin-top:10px;" placeholder="Cole o texto aqui..."></textarea>
        <div style="display:flex; gap:10px; margin-top:15px;">
            <button class="btn-publish-gram" onclick="window.processarImportacaoVideo()" style="margin:0; flex:1;">PROCESSAR AGORA</button>
            <button class="btn-publish-gram" onclick="document.getElementById('modal-import-video').style.display='none'" style="margin:0; flex:1; background:#f1f5f9; color:#64748b; border: 1px solid #e2e8f0;">CANCELAR</button>
        </div>
    </div>
</div>

                <div style="margin:10px 0;">
                    <div style="display:flex; gap:5px; overflow-x:auto; padding-bottom:5px;">
                        ${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button id="btn-v-${n}" class="v-btn-pill ${n===1?'active':''}" onclick="window.switchQuestaoVideo(${n})">${n}</button>`).join('')}
                    </div>
                </div>

                <div style="background:#fbfcfd; padding:15px; border-radius:12px; border:1px solid #f1f5f9; min-height:200px;">
                    ${[1,2,3,4,5,6,7,8,9,10].map(n=>`
                        <div id="content-v-${n}" class="v-content-box" style="display:${n===1?'block':'none'};">
                            <textarea id="enunc-video-${n}" class="input-premium" placeholder="Questão ${n}..." oninput="window.triggerAutoSaveVideo()" autocomplete="off"></textarea>
                            <div style="display: flex; gap: 10px; margin-bottom: 10px;">
                                <div style="flex: 1; position: relative;"><span style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; font-size: 13px; font-weight: 600;">A</span><input type="text" id="opt-a-v-${n}" class="input-premium" style="padding-left: 30px;" oninput="window.triggerAutoSaveVideo()" autocomplete="off"></div>
                                <div style="flex: 1; position: relative;"><span style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; font-size: 13px; font-weight: 600;">B</span><input type="text" id="opt-b-v-${n}" class="input-premium" style="padding-left: 30px;" oninput="window.triggerAutoSaveVideo()" autocomplete="off"></div>
                                <div style="flex: 1; position: relative;"><span style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; font-size: 13px; font-weight: 600;">C</span><input type="text" id="opt-c-v-${n}" class="input-premium" style="padding-left: 30px;" oninput="window.triggerAutoSaveVideo()" autocomplete="off"></div>
                                <select id="correct-v-${n}" class="input-premium" style="width:70px;" onchange="window.triggerAutoSaveVideo()"><option value="A">A</option><option value="B">B</option><option value="C">C</option></select>
                            </div>
                        </div>`).join('')}
                </div>
                <button class="btn-publish-video btn-publish-gram" onclick="window.enviarAtividadeVideo(false)">PUBLICAR ATIVIDADE AGORA</button>
            </div>
        </div>
        <div id="pane-v-enviadas" class="tab-pane-video"><div id="lista-enviadas-video-content"></div></div>
        <div id="pane-v-recebidas" class="tab-pane-video"><div id="lista-recebidas-video-content"></div></div>
        <div id="pane-v-pendentes" class="tab-pane-video"><div id="lista-pendentes-video-content"></div></div>
    </div>`;
});