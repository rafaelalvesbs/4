window.Router.register('videoalunoclm', async () => {
    const db = window.db;
    const { collection, getDocs, query, where, addDoc, serverTimestamp, getDoc, doc } = window.fsMethods;
    const auth = window.authMethods.getAuth();

    let atividadesRecebidas = [];
    let atividadesEnviadas = [];
    let atividadeSelecionada = null;
    let respostasAluno = {};
    let dadosTurmaAluno = null;
    let modoVisualizacao = false;
    let tempoInicio = null;
    let intervaloCronometro = null;
    let questaoAtualIndex = 0;

    let paginaAtualRecebidas = 1;
    let paginaAtualEnviadas = 1;
    const itensPorPagina = window.innerWidth <= 768 ? 7 : 9;

    // --- PROTEÇÃO E SEGURANÇA (IGUAL GRAMÁTICA) ---
    const bloquearAcoes = (e) => { e.preventDefault(); return false; };
    const bloquearTeclado = (e) => {
        if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'v' || e.key === 'a' || e.key === 'p')) e.preventDefault();
    };

    const ativarProtecao = () => {
        document.addEventListener('copy', bloquearAcoes);
        document.addEventListener('paste', bloquearAcoes);
        document.addEventListener('contextmenu', bloquearAcoes);
        document.addEventListener('selectstart', bloquearAcoes);
        document.addEventListener('keydown', bloquearTeclado);
    };

    const desativarProtecao = () => {
        document.removeEventListener('copy', bloquearAcoes);
        document.removeEventListener('paste', bloquearAcoes);
        document.removeEventListener('contextmenu', bloquearAcoes);
        document.removeEventListener('selectstart', bloquearAcoes);
        document.removeEventListener('keydown', bloquearTeclado);
    };

    ativarProtecao();

    window.formatarTempoExterno = (msTotal) => {
        const mins = Math.floor(msTotal / 60000);
        const segs = Math.floor((msTotal % 60000) / 1000);
        return `${mins.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
    };

    // --- CONTEXTO E DADOS ---
    const buscarDadosContexto = async () => {
        const userRef = auth.currentUser;
        if (!userRef) return;
        try {
            const alunoDoc = await getDoc(doc(db, "usuarios", userRef.uid));
            if (alunoDoc.exists()) {
                const dadosUser = alunoDoc.data();
                const qTurma = query(collection(db, "turmas"), where("senha", "==", dadosUser.turma));
                const snapTurma = await getDocs(qTurma);
                if (!snapTurma.empty) {
                    const dadosT = snapTurma.docs[0].data();
                    dadosTurmaAluno = { alunoId: userRef.uid, semestre: dadosT.semestre };
                    window.switchTabVideoAluno('recebidas');
                }
            }
        } catch (e) { console.error("Erro ao carregar perfil:", e); }
    };

    // --- NAVEGAÇÃO E TABS ---
    window.switchTabVideoAluno = async (tab) => {
        document.querySelectorAll('.tab-btn-aluno').forEach(b => b.classList.remove('active'));
        document.getElementById(`btn-tab-${tab}`).classList.add('active');
        document.getElementById('pane-recebidas').style.display = tab === 'recebidas' ? 'block' : 'none';
        document.getElementById('pane-enviadas').style.display = tab === 'enviadas' ? 'block' : 'none';
        
        if (tab === 'recebidas') carregarRecebidas();
        else carregarEnviadasVideoAluno();
    };

    window.carregarEnviadasVideoAluno = async () => {
        const container = document.getElementById('lista-enviadas');
        if (!container) return;

        container.innerHTML = '<div class="loader-container"><div class="spinner-modern"></div></div>';
        
        try {
            const auth = window.authMethods.getAuth();
            const q = query(
                collection(db, "respostas_alunos"), 
                where("alunoId", "==", String(auth.currentUser.uid).trim()),
                where("tipo", "==", "video")
            );

            const snap = await getDocs(q);
            const todasEnviadas = snap.docs.map(docSnap => ({
                ...docSnap.data(),
                idResp: docSnap.id
            }));

            // Ordenação por data
            todasEnviadas.sort((a, b) => (b.dataEntrega?.seconds || 0) - (a.dataEntrega?.seconds || 0));
            
            // Lógica de Paginação
            const totalPaginas = Math.ceil(todasEnviadas.length / itensPorPagina);
            const inicio = (paginaAtualEnviadas - 1) * itensPorPagina;
            const fim = inicio + itensPorPagina;
            const itensExibidos = todasEnviadas.slice(inicio, fim);

            const isMobile = window.innerWidth <= 768;

            let html = itensExibidos.length ? itensExibidos.map(atv => {
                const dataFmt = atv.dataEntrega ? new Date(atv.dataEntrega.seconds * 1000).toLocaleDateString('pt-BR') : '---';
                const tempoStr = String(atv.tempoGasto || "00:00");
                const tituloTratado = (isMobile && atv.titulo && atv.titulo.length > 26) 
                    ? atv.titulo.substring(0, 26) + '...' 
                    : (atv.titulo || 'Atividade de Vídeo');
                
                return `
                <div class="card-premium-list enviada" style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 12px; border-left: 5px solid #003058; background: #fff; border-radius: 12px; margin-bottom: 10px; box-shadow: 0 2px 5px rgba(0,0,0,0.05); min-height: 45px; width: 100%; box-sizing: border-box;">
                    <h3 class="atv-titulo-list" style="margin: 0; font-size: 13px; color: #003058; font-weight: 700; flex: 1; white-space: ${isMobile ? 'nowrap' : 'normal'}; overflow: ${isMobile ? 'hidden' : 'visible'}; text-overflow: ${isMobile ? 'ellipsis' : 'clip'}; text-align: left; min-width: 0;">${tituloTratado}</h3>
                    <div style="display: flex; align-items: center; gap: 12px; flex-shrink: 0; justify-content: flex-end; margin-left: auto;">
                        ${!isMobile ? `
                            <div style="font-size: 10px; color: #64748b; font-weight: 700; display: flex; align-items: center; gap: 4px;">
                                <i class="fa-regular fa-calendar-check"></i> ${dataFmt}
                            </div>
                            <div style="font-size: 10px; color: #64748b; font-weight: 700; display: flex; align-items: center; gap: 4px;">
                                <i class="fa-regular fa-clock"></i> ${tempoStr.slice(0, 5)}
                            </div>
                        ` : ''}
                        <span style="background: #003058; color: #fff; font-size: 10px; padding: 4px 10px; border-radius: 6px; font-weight: 900; white-space: nowrap; box-shadow: 0 2px 4px rgba(0,48,88,0.15);">
                            ${atv.nota}
                        </span>
                        <button class="btn-olho-revisao" onclick="window.revisarAtividadeVideoAluno('${atv.idResp}')" style="background: #003058; border: none; width: 30px; height: 30px; border-radius: 8px; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: 0.2s;">
                            <i class="fa-solid fa-eye" style="font-size: 12px;"></i>
                        </button>
                    </div>
                </div>`;
            }).join('') : '<div class="empty-state">Você ainda não enviou atividades de vídeo.</div>';

            // Adiciona os botões de página se houver mais de uma
            if (totalPaginas > 1) {
                let botoes = '';
                for (let i = 1; i <= totalPaginas; i++) {
                    const isActive = parseInt(i) === parseInt(paginaAtualEnviadas);
                    botoes += `<button class="page-btn ${isActive ? 'active' : ''}" onclick="window.mudarPaginaEnviadasVideo(${i})">${i}</button>`;
                }
                // Adicionado style="bottom: 25px;" para subir o índice
                html += `<div class="paginacao-wrap" style="bottom: 15px;">${botoes}</div>`;
            }

            container.innerHTML = html;
        } catch (err) {
            console.error("Erro ao carregar Enviadas:", err);
            container.innerHTML = '<div class="empty-state">Erro ao carregar histórico.</div>';
        }
    };

    window.revisarAtividadeVideoAluno = async (idResp) => {
        const auth = window.authMethods.getAuth();
        const docRef = doc(db, "respostas_alunos", idResp);
        const snap = await getDoc(docRef);
        
        if (snap.exists()) {
            const data = snap.data();
            const snapOrig = await getDoc(doc(db, "atividades_enviadas", data.atividadeId));
            
            if (snapOrig.exists()) {
                atividadeSelecionada = { id: snapOrig.id, ...snapOrig.data() };
                respostasAluno = data.respostas;
                modoVisualizacao = true;
                
                document.getElementById('main-view-aluno').style.display = 'none';
                document.getElementById('view-resolver').style.display = 'block';
                document.getElementById('header-atv-titulo').innerText = "Revisão: " + atividadeSelecionada.titulo;
                
                // Esconde cronômetro na revisão
                const crono = document.getElementById('tempo-cronometro');
                if(crono) {
                    crono.parentElement.style.display = 'none';
                    crono.innerText = "00:00";
                }
                
                window.irParaQuestaoVideo(0);
            }
        }
    };

    const carregarRecebidas = async () => {
        if (!dadosTurmaAluno || !dadosTurmaAluno.semestre) return;

        const container = document.getElementById('lista-recebidas');
        container.innerHTML = '<div class="loader-container"><div class="spinner-modern"></div></div>';
        
        try {
            // 1. Buscar todas as atividades de vídeo para o semestre do aluno
            const qAtv = query(collection(db, "atividades_enviadas"), 
                where("semestre", "==", dadosTurmaAluno.semestre), 
                where("tipo", "==", "video")
            );
            const snapAtv = await getDocs(qAtv);

            // 2. Buscar quais atividades ESSE ALUNO já respondeu
            const qResp = query(collection(db, "respostas_alunos"), 
                where("alunoId", "==", auth.currentUser.uid),
                where("tipo", "==", "video")
            );
            const snapResp = await getDocs(qResp);
            
            // Criar um Set de IDs respondidos para busca rápida e limpa
            const respondidasIds = new Set(snapResp.docs.map(d => d.data().atividadeId));

            // 3. Filtrar: mostrar apenas as que NÃO estão no Set de respondidas
            atividadesRecebidas = snapAtv.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(atv => !respondidasIds.has(atv.id));

            atividadesRecebidas.sort((a, b) => (b.dataEnvio?.seconds || 0) - (a.dataEnvio?.seconds || 0));
            
            exibirCardsRecebidas();
        } catch (e) { 
            console.error("Erro ao carregar vídeos:", e);
            container.innerHTML = '<p style="text-align:center; color:red;">Erro ao carregar atividades.</p>';
        }
    };

    const exibirCardsRecebidas = () => {
        const container = document.getElementById('lista-recebidas');
        const inicio = (paginaAtualRecebidas - 1) * itensPorPagina;
        const fim = inicio + itensPorPagina;
        const itensExibidos = atividadesRecebidas.slice(inicio, fim);
        const totalPaginas = Math.ceil(atividadesRecebidas.length / itensPorPagina);

        let html = itensExibidos.length ? itensExibidos.map(atv => `
            <div class="card-premium-list" style="border-left:5px solid #003058; cursor:pointer;" onclick="window.confirmarInicioVideo('${atv.id}')">
                <div style="flex:1;">
                    <h3 class="atv-titulo-list">${atv.titulo}</h3>
                </div>
                <div style="display:flex; align-items:center; gap:12px;">
                    <span style="font-size:9px; background:#003058; color:#fff; padding:3px 8px; border-radius:4px; font-weight:700;">
                        ${atv.prazo ? atv.prazo.split('-').reverse().join('/') : 'Sem prazo'}
                    </span>
                    <i class="fa-solid fa-play-circle" style="color:#003058; font-size:16px;"></i>
                </div>
            </div>
        `).join('') : '<div class="empty-state">Nenhuma atividade de vídeo pendente.</div>';

if (totalPaginas > 1) {
            let botoes = '';
            for (let i = 1; i <= totalPaginas; i++) {
                const isActive = parseInt(i) === parseInt(paginaAtualRecebidas);
                botoes += `<button class="page-btn ${isActive ? 'active' : ''}" onclick="window.mudarPaginaRecebidas(${i})">${i}</button>`;
            }
            // Adicionado style="bottom: 25px;" para subir o índice
            html += `<div class="paginacao-wrap" style="bottom: 15px;">${botoes}</div>`;
        }

        container.innerHTML = html;    };

    window.mudarPaginaRecebidas = (novaPagina) => {
        paginaAtualRecebidas = novaPagina;
        exibirCardsRecebidas();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.mudarPaginaEnviadasVideo = (novaPagina) => {
        paginaAtualEnviadas = novaPagina;
        carregarEnviadasVideoAluno();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // --- LÓGICA DE RESOLUÇÃO (PILLS) ---
    window.confirmarInicioVideo = (id) => {
        atividadeSelecionada = atividadesRecebidas.find(a => a.id === id);
        document.getElementById('modal-aviso-cronometro').style.display = 'flex';
    };

    window.comecarDeVezVideo = () => {
        // 1. Esconde o modal e troca as telas
        document.getElementById('modal-aviso-cronometro').style.display = 'none';
        document.getElementById('main-view-aluno').style.display = 'none';
        document.getElementById('view-resolver').style.display = 'block';
        document.getElementById('header-atv-titulo').innerText = atividadeSelecionada.titulo;
        
        // 2. Reseta estados e marca o tempo de início
        respostasAluno = {}; 
        questaoAtualIndex = 0; 
        modoVisualizacao = false; 
        tempoInicio = Date.now();

        // Garante que o cronômetro volte a aparecer caso venha de uma revisão
        const crono = document.getElementById('tempo-cronometro');
        if(crono) crono.parentElement.style.display = 'block';

        // 3. Renderiza a primeira questão (isso cria o elemento #tempo-cronometro no DOM)
        window.irParaQuestaoVideo(0);

        // 4. Inicia o cronômetro com lógica de alta frequência (igual à Gramática)
        if (intervaloCronometro) clearInterval(intervaloCronometro);
        
        intervaloCronometro = setInterval(() => {
            const display = document.getElementById('tempo-cronometro');
            if (display) {
                const decorridoMs = Date.now() - tempoInicio;
                // Usa a função global de formatar tempo
                const tempoFmt = window.formatarTempoExterno(decorridoMs);
                // Exibe MM:SS (cortando os milissegundos)
                display.innerText = tempoFmt.slice(0, 5);
            }
        }, 50); // Rodar a cada 50ms garante que o relógio não "engasgue"

        // 5. Configura botão de explicação
        const btnExp = document.getElementById('btn-explicacao-aluno');
        if (btnExp) {
            btnExp.style.display = atividadeSelecionada.explicacao ? 'flex' : 'none';
        }
        
        window.mostrarExplicacaoVideo = () => {
            const corpo = document.getElementById('corpo-explicacao-aluno');
            if (corpo && atividadeSelecionada.explicacao) {
                // Converte **texto** em negrito HTML
                const textoFormatado = atividadeSelecionada.explicacao.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                corpo.innerHTML = textoFormatado;
                document.getElementById('modal-explicacao-aluno').style.display = 'flex';
            }
        };
    };

    window.irParaQuestaoVideo = (idx) => {
        questaoAtualIndex = idx;
        const q = atividadeSelecionada.questoes[idx];
        const isMobile = window.innerWidth <= 600;
        const videoIdOriginal = atividadeSelecionada.urlVideo || "";
        const idLimpo = window.extrairVideoID(videoIdOriginal);

        let navHtml = '';
        if (isMobile) {
            const questoesM = atividadeSelecionada.questoes;
            let primeiraLinha = '<div style="display:flex; gap:6px; margin-bottom:8px; justify-content:center; width:100%;">';
            let segundaLinha = '<div style="display:flex; gap:6px; justify-content:center; width:100%;">';
            
            questoesM.forEach((_, i) => {
                const btnHtml = `<button onclick="window.irParaQuestaoVideo(${i})" class="g-btn-pill ${i === idx ? 'active' : ''} ${respostasAluno[i] ? 'respondida' : ''}">${i + 1}</button>`;
                if (i < 5) primeiraLinha += btnHtml;
                else segundaLinha += btnHtml;
            });
            
            primeiraLinha += '</div>';
            segundaLinha += '</div>';
            navHtml = `<div style="display:flex; flex-direction:column; width:100%;">${primeiraLinha}${segundaLinha}</div>`;
        } else {
            navHtml = atividadeSelecionada.questoes.map((_, i) => `
                <button onclick="window.irParaQuestaoVideo(${i})" class="g-btn-pill ${i === idx ? 'active' : ''} ${respostasAluno[i] ? 'respondida' : ''}">${i + 1}</button>
            `).join('');
        }

        const navContainer = document.getElementById('nav-questoes');
        navContainer.innerHTML = navHtml;
        if (isMobile) navContainer.style.display = 'block';

        const playerExistente = document.getElementById('video-player-p4f');
        if (playerExistente) {
            const questionArea = document.querySelector('.question-area');
            if (questionArea) {
                questionArea.innerHTML = `
                    <h3 style="color:#003058; font-size:15px; font-weight:800; margin-bottom:15px; line-height:1.4; text-align:left;">${q.enunciado}</h3>
                    <div class="opcoes-lista" style="${modoVisualizacao ? 'pointer-events: none;' : ''}">
                        ${['A', 'B', 'C'].map(letra => {
                            const textoOpcao = q[`opt${letra}`] || q.opcoes?.[letra] || '';
                            const selecionada = respostasAluno[idx] === letra;
                            let classeExtra = '';
                            if (modoVisualizacao) {
                                const ehCorreta = letra === q.correta;
                                if (ehCorreta) classeExtra = 'correta-view';
                                else if (selecionada) classeExtra = 'errada-view';
                            } else if (selecionada) {
                                classeExtra = 'selected';
                            }
                            return `
                                <div class="opcao-card ${classeExtra}" onclick="${modoVisualizacao ? '' : `window.setRespVideo(${idx}, '${letra}')`}">
                                    <div class="letra-indicador">${letra}</div>
                                    <div style="font-weight:600;">${textoOpcao}</div>
                                </div>`;
                        }).join('')}
                    </div>
                    <div class="container-navegacao-setas" style="margin-top:20px; display: flex; justify-content: center; gap: ${isMobile ? '80px' : '20px'}; width: 100%;">
                        <button class="btn-seta-nav" onclick="window.irParaQuestaoVideo(${idx - 1})" ${idx === 0 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></button>
                        <button class="btn-seta-nav" onclick="window.irParaQuestaoVideo(${idx + 1})" ${idx === atividadeSelecionada.questoes.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                    ${(!modoVisualizacao && idx === atividadeSelecionada.questoes.length - 1) ? `
                        <button class="btn-acao-enviar" style="width:100%; margin-top:20px;" onclick="window.finalizarVideo()">FINALIZAR ATIVIDADE</button>
                    ` : ''}`;
                return; 
            }
        }

        document.getElementById('render-pergunta').innerHTML = `
            <div class="video-resolver-layout" style="${isMobile ? 'display:block;' : 'display:grid; grid-template-columns: 1.2fr 0.8fr; gap:20px;'}">
                <div class="video-area" id="video-player-p4f" style="${isMobile ? 'margin-bottom:20px;' : ''}">
                    <div class="video-wrapper-premium" style="position: relative; padding-bottom: 56.25%; height: 0; border-radius:15px; overflow:hidden; background:black; box-shadow: 0 10px 20px rgba(0,0,0,0.2);">
                        ${idLimpo ? `
                            <iframe 
                                src="https://www.youtube-nocookie.com/embed/${idLimpo}?autoplay=0&rel=0&modestbranding=1&showinfo=0&cc_load_policy=1"
                                frameborder="0" 
                                style="position:absolute; top:0; left:0; width:100%; height:100%;" 
                                allowfullscreen>
                            </iframe>
                        ` : '<div style="color:white; text-align:center; padding-top:20%;">Vídeo Indisponível</div>'}
                    </div>
                </div>
                <div class="question-area" style="background:#fff; padding:20px; border-radius:15px; border:1px solid #f1f5f9; min-height:350px;">
                    <h3 style="color:#003058; font-size:15px; font-weight:800; margin-bottom:15px; line-height:1.4; text-align:left;">${q.enunciado}</h3>
                    <div class="opcoes-lista" style="${modoVisualizacao ? 'pointer-events: none;' : ''}">
                        ${['A', 'B', 'C'].map(letra => {
                            const textoOpcao = q[`opt${letra}`] || q.opcoes?.[letra] || '';
                            const selecionada = respostasAluno[idx] === letra;
                            let classeExtra = '';
                            if (modoVisualizacao) {
                                if (letra === q.correta) classeExtra = 'correta-view';
                                else if (selecionada) classeExtra = 'errada-view';
                            } else if (selecionada) {
                                classeExtra = 'selected';
                            }
                            return `
                                <div class="opcao-card ${classeExtra}" onclick="${modoVisualizacao ? '' : `window.setRespVideo(${idx}, '${letra}')`}">
                                    <div class="letra-indicador">${letra}</div>
                                    <div style="font-weight:600;">${textoOpcao}</div>
                                </div>`;
                        }).join('')}
                    </div>
                    <div class="container-navegacao-setas" style="margin-top:20px; display: flex; justify-content: center; gap: ${isMobile ? '80px' : '20px'}; width: 100%;">
                        <button class="btn-seta-nav" onclick="window.irParaQuestaoVideo(${idx-1})" ${idx === 0 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></button>
                        <button class="btn-seta-nav" onclick="window.irParaQuestaoVideo(${idx+1})" ${idx === atividadeSelecionada.questoes.length-1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                    ${(!modoVisualizacao && idx === atividadeSelecionada.questoes.length - 1) ? `
                        <button class="btn-acao-enviar" style="width:100%; margin-top:20px;" onclick="window.finalizarVideo()">FINALIZAR ATIVIDADE</button>
                    ` : ''}
                </div>
            </div>`;
    };

    window.setRespVideo = (idx, letra) => {
        respostasAluno[idx] = letra;
        window.irParaQuestaoVideo(idx);
    };

    window.confirmarAcao = (mensagem, callback) => {
        const modal = document.getElementById('modal-confirmacao-moderno');
        document.getElementById('confirm-msg').innerText = mensagem;
        modal.style.display = 'flex';
        window.confirmCallback = () => {
            modal.style.display = 'none';
            callback();
        };
    };

    window.exibirAlertaMensagem = (titulo, msg) => {
        const modal = document.getElementById('modal-alerta-simples');
        document.getElementById('alerta-titulo').innerText = titulo;
        document.getElementById('alerta-msg').innerText = msg;
        modal.style.display = 'flex';
    };

    window.finalizarVideo = () => {
        const total = atividadeSelecionada.questoes.length;
        const respondidas = Object.keys(respostasAluno).length;
        
        if (respondidas < total) {
            window.exibirAlertaMensagem("Atenção", `Você respondeu ${respondidas} de ${total} questões. Responda todas antes de enviar.`);
            return;
        }

        window.confirmarAcao("Deseja finalizar e enviar suas respostas?", window.executarEnvioVideo);
    };

    window.executarEnvioVideo = async () => {
        const btn = document.querySelector('.btn-acao-enviar');
        if(btn && btn.disabled) return;
        
        if(btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ENVIANDO...';
        }

        if (intervaloCronometro) clearInterval(intervaloCronometro);
        const tempoTotalMs = Date.now() - tempoInicio;
        const tempoFormatado = window.formatarTempoExterno(tempoTotalMs);
        
        let acertos = 0;
        atividadeSelecionada.questoes.forEach((q, i) => { 
            if(respostasAluno[i] === q.correta) acertos++; 
        });
        
        const notaFinal = ((acertos / atividadeSelecionada.questoes.length) * 10).toFixed(1);
        
        try {
            const auth = window.authMethods.getAuth();
            const alunoDoc = await getDoc(doc(db, "usuarios", auth.currentUser.uid));
            const nomeAluno = alunoDoc.exists() ? alunoDoc.data().nome : "Aluno";

            await addDoc(collection(db, "respostas_alunos"), {
                alunoId: String(auth.currentUser.uid).trim(),
                nomeAluno: nomeAluno,
                atividadeId: String(atividadeSelecionada.id).trim(),
                titulo: String(atividadeSelecionada.titulo || "Atividade de Vídeo").trim(),
                tipo: "video",
                tipoAtividade: "video",
                nota: notaFinal,
                tempoGasto: tempoFormatado,
                semestre: dadosTurmaAluno.semestre,
                respostas: respostasAluno,
                dataEntrega: serverTimestamp()
            });
            
            // Injeta os valores no modal e exibe
            document.getElementById('resultado-nota-valor').innerText = notaFinal;
            document.getElementById('resultado-tempo-valor').innerText = tempoFormatado.slice(0, 5);
            document.getElementById('modal-resultado-nota').style.display = 'flex';

            // Reset do botão para o estado original
            if(btn) {
                btn.disabled = false;
                btn.innerHTML = 'FINALIZAR ATIVIDADE';
            }

            // Função para fechar o modal e voltar (adicione esta função abaixo ou no escopo global)
            window.fecharEIrParaEnviadasVideo = () => {
                const playerArea = document.getElementById('render-pergunta');
                if (playerArea) playerArea.innerHTML = '';
                
                document.getElementById('modal-resultado-nota').style.display = 'none';
                document.getElementById('view-resolver').style.display = 'none';
                document.getElementById('main-view-aluno').style.display = 'block';
                window.switchTabVideoAluno('enviadas');
            };

        } catch (e) {
            console.error("Erro ao salvar respostas:", e);
            window.exibirAlertaMensagem("Erro", "Não conseguimos entregar sua atividade.");
            if(btn) {
                btn.disabled = false;
                btn.innerText = 'FINALIZAR ATIVIDADE';
            }
        }
    };

    window.extrairVideoID = (url) => {
        if (!url) return false;
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
        const match = url.match(regExp);
        return (match && match[2].length === 11) ? match[2] : false;
    };

    window.voltarParaListaVideo = () => {
        const acaoSair = () => {
            if (intervaloCronometro) clearInterval(intervaloCronometro);
            
            // Para o vídeo removendo o iframe do DOM
            const playerArea = document.getElementById('render-pergunta');
            if (playerArea) playerArea.innerHTML = '';

            const tabDestino = modoVisualizacao ? 'enviadas' : 'recebidas';
            
            atividadeSelecionada = null;
            respostasAluno = {};
            questaoAtualIndex = 0;
            modoVisualizacao = false;

            document.getElementById('view-resolver').style.display = 'none';
            document.getElementById('main-view-aluno').style.display = 'block';
            window.switchTabVideoAluno(tabDestino);
        };

        if (modoVisualizacao) acaoSair();
        else window.confirmarAcao("Deseja realmente sair? Seu progresso nesta tentativa será perdido.", acaoSair);
    };

    setTimeout(buscarDadosContexto, 300);

    return `
    <style>
        .gram-aluno-wrapper { padding: 12px; font-family: 'Inter', sans-serif; }
        .tab-btn-aluno { padding:10px 15px; border:none; background:none; font-weight:700; color:#94a3b8; cursor:pointer; border-bottom:3px solid transparent; }
        .tab-btn-aluno.active { color:#003058; border-bottom-color:#003058; }
        .card-premium-list { background:#fff; padding: 12px; border-radius:12px; margin-bottom:10px; display:flex; align-items: center; justify-content: space-between; box-shadow:0 2px 5px rgba(0,0,0,0.05); }
        .atv-titulo-list { margin:0; font-size:14px; color:#003058; font-weight:700; }
        .loader-container { display: flex; justify-content: center; padding: 40px; }
        .spinner-modern { width: 40px; height: 40px; border: 4px solid #f1f5f9; border-top: 4px solid #003058; border-radius: 50%; animation: spin 0.8s linear infinite; }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        
        .header-resolver-top { display:flex; align-items:center; background:#003058; padding:12px; border-radius:12px; margin-bottom:12px; color:#fff; justify-content: space-between; }
        .g-btn-pill { min-width:34px; height:34px; border-radius:8px; border:1px solid #e2e8f0; background:#fff; font-weight:700; cursor:pointer; margin: 0 3px; }
        .g-btn-pill.active { background:#003058; color:#fff; }
        .g-btn-pill.respondida:not(.active) { background:#e2e8f0; }

        .opcao-card { display:flex; align-items:center; padding:15px; background:#fff; border:1px solid #e2e8f0; border-radius:12px; cursor:pointer; font-size:14px; margin-bottom:12px; transition: all 0.2s ease; }
        .opcao-card.selected { border-color:#003058; border-width: 2px; background:#fff; box-shadow: 0 4px 6px -1px rgba(0, 48, 88, 0.1); }
        .opcao-card .letra-indicador { background: #f8fafc; border: 1px solid #e2e8f0; }
        .opcao-card.selected .letra-indicador { background: #003058; color: #fff; border-color: #003058; }
        .letra-indicador { font-weight:900; background:#f1f5f9; width:26px; height:26px; border-radius:50%; display:flex; align-items:center; justify-content:center; margin-right:10px; font-size:11px; color:#003058; flex-shrink:0; }
        
        .btn-seta-nav { background: #fff; border: 1px solid #e2e8f0; width: 40px; height: 40px; border-radius: 50%; color: #003058; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.2s; }
        .btn-seta-nav:hover:not(:disabled) { background: #f8fafc; border-color: #cbd5e1; }
        .btn-seta-nav:disabled { opacity: 0.3; cursor: not-allowed; }
        .btn-seta-nav:disabled { opacity: 0.4; cursor: not-allowed; }
        .btn-acao-enviar { background:#003058; color:#fff; border:none; height:46px; border-radius:12px; font-weight:700; cursor:pointer; }
        
       /* Estilo Paginação Premium Plata4four */
        @media (min-width: 769px) {
            #pane-recebidas, #pane-enviadas { position: relative; min-height: 540px; padding-bottom: 60px; }
            .paginacao-wrap { display: flex; justify-content: center; gap: 8px; position: absolute; bottom: 0; left: 0; right: 0; height: 50px; align-items: center; }
        }
        @media (max-width: 768px) {
            .paginacao-wrap { display: flex; justify-content: center; gap: 8px; margin-top: 20px; padding-bottom: 20px; }
        }
        .page-btn { padding: 8px 14px; border: 1px solid #e2e8f0; background: #fff; border-radius: 8px; cursor: pointer; font-weight: 700; color: #003058; transition: 0.2s; }
        .page-btn.active { background: #003058 !important; color: #fff !important; border-color: #003058 !important; }
        .page-btn:hover:not(.active) { background: #f1f5f9; }
        
.modal-aluno { position:fixed; inset:0; background:rgba(0,48,88,0.4); backdrop-filter: blur(6px); display:none; align-items:center; justify-content:center; padding:20px; z-index:9999; }
        .modal-content-aluno { background:#fff; width:100%; max-width:380px; border-radius:24px; padding:30px; text-align:center; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1); }
        
        .resultado-score-circle { 
            width: 140px; 
            height: 140px; 
            border-radius: 50%; 
            background: #fff; 
            border: 8px solid #003058; 
            display: flex; 
            flex-direction: column; 
            align-items: center; 
            justify-content: center; 
            margin: 0 auto 20px auto; 
            box-shadow: 0 10px 20px rgba(0,48,88,0.15);
        }
        .score-num { font-size: 48px; font-weight: 900; color: #003058; line-height: 1; }
        .score-label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 800; margin-top: 5px; letter-spacing: 1px; }
        .tempo-badge-resultado {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            background: #f1f5f9;
            padding: 8px 16px;
            border-radius: 20px;
            color: #475569;
            font-size: 13px;
            font-weight: 700;
            margin-bottom: 25px;
        }

        .modal-explicacao-premium {
            background: #fefce8 !important;
            border: 2px solid #eab308;
            width: 92%;
            max-width: 420px;
            border-radius: 24px;
            padding: 25px;
            display: flex;
            flex-direction: column;
            box-shadow: 0 20px 25px -5px rgba(234, 179, 8, 0.2);
        }

        .corpo-scroll-gram { background: white; padding: 20px; border-radius: 12px; border: 1px inset #fef08a; margin-bottom: 20px; text-align: left; }

       @media (min-width: 1024px) {
            .modal-explicacao-premium { 
                max-width: 800px; 
                height: 95vh; 
                padding: 35px; 
                display: flex; 
                flex-direction: column;
            }
            .corpo-scroll-gram { 
                flex-grow: 1; 
                overflow-y: auto; 
                margin-bottom: 20px;
                padding-right: 10px;
            }
            /* Scrollbar personalizada para manter o estilo limpo */
            .corpo-scroll-gram::-webkit-scrollbar { width: 6px; }
            .corpo-scroll-gram::-webkit-scrollbar-thumb { background: #eab308; border-radius: 10px; }
        }

        @media (max-width: 1023px) {
            .modal-explicacao-premium { height: 90vh; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column; }
            .corpo-scroll-gram { overflow-y: auto; flex-grow: 1; -webkit-overflow-scrolling: touch; }
        }
        .opcao-card.correta-view { border-color:#10b981 !important; background:#ecfdf5 !important; }
        .opcao-card.correta-view .letra-indicador { background:#10b981 !important; color:#fff !important; border-color:#10b981 !important; }
        .opcao-card.errada-view { border-color:#ef4444 !important; background:#fef2f2 !important; }
        .opcao-card.errada-view .letra-indicador { background:#ef4444 !important; color:#fff !important; border-color:#ef4444 !important; }
    </style>

    <div class="gram-aluno-wrapper">
        <div id="modal-explicacao-aluno" class="modal-aluno" onclick="if(event.target===this) document.getElementById('modal-explicacao-aluno').style.display='none'">
            <div class="modal-explicacao-premium">
                <div style="flex-shrink: 0; text-align: center;">
                    <div style="display: flex; align-items: center; justify-content: center; margin-bottom: 15px;">
                        <div style="background: #eab308; width: 50px; height: 50px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(234, 179, 8, 0.4);">
                            <i class="fa-solid fa-lightbulb" style="color: white; font-size: 24px;"></i>
                        </div>
                    </div>
                    <h2 style="color:#854d0e; font-size:18px; margin-bottom:10px; font-weight:900; text-transform: uppercase; letter-spacing: 0.5px;">EXPLICAÇÃO</h2>
                </div>

                <div class="corpo-scroll-gram">
                    <div id="corpo-explicacao-aluno" style="color:#713f12; font-size:16px; line-height:1.8; white-space:pre-wrap; font-weight: 500; padding-bottom: 10px;"></div>
                </div>

                <div style="flex-shrink: 0;">
                    <button onclick="document.getElementById('modal-explicacao-aluno').style.display='none'" style="width:100%; background:#eab308; color:#fff; border:none; height:48px; border-radius:12px; font-weight:800; cursor:pointer; font-size: 14px; box-shadow: 0 4px 0 #ca8a04;">
                        FECHAR EXPLICAÇÃO
                    </button>
                </div>
            </div>
        </div>

       <div id="modal-confirmacao-moderno" class="modal-aluno" style="z-index: 10000;">
            <div class="modal-content-aluno">
                <div style="font-size:80px; color:#003058; margin-bottom:25px; filter: drop-shadow(0 4px 10px rgba(0,48,88,0.2));">
                    <i class="fa-solid fa-circle-question"></i>
                </div>
                <h2 style="color:#003058; font-size:22px; margin-bottom:12px; font-weight:800;">Confirmação</h2>
                <p id="confirm-msg" style="color:#64748b; font-size:15px; margin-bottom:30px; line-height:1.5; padding: 0 10px;"></p>
                <div style="display:flex; justify-content: center; gap:12px; width: 100%;">
                    <button onclick="document.getElementById('modal-confirmacao-moderno').style.display='none'" style="flex: 1; max-width: 135px; height: 45px; background:#f1f5f9; color:#64748b; border:none; border-radius:12px; font-weight:700; cursor:pointer; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">CANCELAR</button>
                    <button onclick="window.confirmCallback()" style="flex: 1; max-width: 135px; height: 45px; background:#003058; color:#fff; border:none; border-radius:12px; font-weight:700; cursor:pointer; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">CONFIRMAR</button>
                </div>
            </div>
        </div>

        <div id="modal-alerta-simples" class="modal-aluno" style="z-index: 10001;">
            <div class="modal-content-aluno">
                <div style="font-size:35px; color:#003058; margin-bottom:15px;"><i class="fa-solid fa-circle-exclamation"></i></div>
                <h2 id="alerta-titulo" style="color:#003058; font-size:18px; margin-bottom:10px; font-weight:800;">Aviso</h2>
                <p id="alerta-msg" style="color:#64748b; font-size:14px; margin-bottom:25px; line-height:1.5;"></p>
                <button onclick="document.getElementById('modal-alerta-simples').style.display='none'" style="width:100%; background:#003058; color:#fff; border:none; height:46px; border-radius:12px; font-weight:700; cursor:pointer;">ENTENDI</button>
            </div>
        </div>

        <div id="modal-aviso-cronometro" class="modal-aluno">
            <div class="modal-content-aluno">
                <i class="fa-solid fa-play-circle" style="font-size:40px; color:#003058; margin-bottom:15px;"></i>
                <h2 style="color:#003058; font-size:20px; font-weight:800;">Iniciar Vídeo Aula</h2>
                <p style="color:#64748b; font-size:14px; margin-bottom:25px;">Assista ao vídeo com atenção e responda as questões. Seu tempo será registrado.</p>
                <button class="btn-acao-enviar" style="width:100%;" onclick="window.comecarDeVezVideo()">INICIAR AGORA</button>
            </div>
        </div>

        <div id="modal-resultado-nota" class="modal-aluno" style="z-index: 10002;">
            <div class="modal-content-aluno" style="padding: 40px 30px;">
                <div class="resultado-score-circle">
                    <span class="score-label">Sua Nota</span>
                    <span class="score-num" id="resultado-nota-valor">0.0</span>
                </div>
                <h2 style="color:#003058; font-size:24px; margin-bottom:10px; font-weight:900;">Muito bem!</h2>
                <div class="tempo-badge-resultado">
                    <i class="fa-regular fa-clock"></i>
                    <span>Tempo:</span>
                    <span id="resultado-tempo-valor">00:00</span>
                </div>
                <button onclick="window.fecharEIrParaEnviadasVideo()" style="width:100%; background:#003058; color:#fff; border:none; height:55px; border-radius:18px; font-weight:800; cursor:pointer; font-size:16px; box-shadow: 0 4px 15px rgba(0,48,88,0.3); transition: 0.3s;">
                    CONCLUIR ATIVIDADE
                </button>
            </div>
        </div>

        <div id="main-view-aluno">
            <h1 style="color:#003058; font-size:24px; font-weight:900; margin-bottom:5px;">Vídeos</h1>
            <p style="color:#94a3b8; font-size:14px; margin-bottom:20px;">Assista e responda as atividades em vídeo.</p>
            
            <div style="display:flex; border-bottom:1px solid #e2e8f0; margin-bottom:15px;">
                <button id="btn-tab-recebidas" class="tab-btn-aluno" onclick="window.switchTabVideoAluno('recebidas')">Recebidas</button>
                <button id="btn-tab-enviadas" class="tab-btn-aluno" onclick="window.switchTabVideoAluno('enviadas')">Enviadas</button>
            </div>

            <div id="pane-recebidas"><div id="lista-recebidas"></div></div>
            <div id="pane-enviadas" style="display:none;"><div id="lista-enviadas"></div></div>
        </div>
<div id="view-resolver" style="display:none;">
            <div class="header-resolver-top desktop-only-header" style="display:flex; align-items:center; justify-content:space-between; padding:12px; background:#003058; border-radius:12px; margin-bottom:12px; color:#fff;">
                <div style="display:flex; align-items:center; gap:10px; flex:1; min-width: 0;">
                    <button onclick="window.voltarParaListaVideo()" style="background:rgba(255,255,255,0.15); border:none; color:white; width:32px; height:32px; border-radius:8px; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:0.2s;"><i class="fa-solid fa-arrow-left"></i></button>
                    <span id="header-atv-titulo" style="font-weight:700; font-size:14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"></span>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <button id="btn-explicacao-aluno" onclick="window.mostrarExplicacaoVideo()" style="background:none; border:none; color:#eab308; width:36px; height:36px; cursor:pointer; display:none; align-items:center; justify-content:center; flex-shrink:0; transition:0.2s; font-size: 22px; filter: drop-shadow(0 0 5px rgba(234,179,8,0.2));">
                        <i class="fa-solid fa-lightbulb"></i>
                    </button>
                    <div style="background:rgba(255,255,255,0.2); padding:5px 12px; border-radius:8px; font-weight:800; font-size:12px;">
                        <i class="fa-solid fa-clock"></i> <span id="tempo-cronometro">00:00</span>
                    </div>
                </div>
            </div>

            <div class="header-resolver-top mobile-only-header" style="display:none; flex-direction: column; align-items: flex-start; gap: 10px; padding: 15px; background:#003058; border-radius:12px; color:#fff; margin-bottom:12px;">
                <div id="header-atv-titulo-mob" style="width: 100%; font-size: 16px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 8px; font-weight:700; line-height: 1.2;"></div>
                <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 10px;">
                    <button onclick="window.voltarParaListaVideo()" style="background:rgba(255,255,255,0.15); border:none; color:white; width:32px; height:32px; border-radius:8px; cursor:pointer; display:flex; align-items:center; justify-content:center;"><i class="fa-solid fa-arrow-left"></i></button>
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <button id="btn-explicacao-aluno-mob" onclick="window.mostrarExplicacaoVideo()" style="background:none; border:none; color:#eab308; width:36px; height:36px; cursor:pointer; display:none; align-items:center; justify-content:center; font-size: 22px;"><i class="fa-solid fa-lightbulb"></i></button>
                        <div style="background:rgba(255,255,255,0.2); padding:5px 12px; border-radius:8px; font-weight:800; font-size:12px;"><i class="fa-solid fa-clock"></i> <span id="tempo-cronometro-mob">00:00</span></div>
                    </div>
                </div>
            </div>

            <style>
                @media (max-width: 600px) {
                    .desktop-only-header { display: none !important; }
                    .mobile-only-header { display: flex !important; }
                }
            </style>

            <style>
                /* Estilos Desktop (Padrão) */
                #header-video-resolver { display:flex; align-items:center; justify-content:space-between; padding:12px; background:#003058; border-radius:12px; color:white; margin-bottom:12px; }
                #header-atv-titulo-container { display:flex; align-items:center; gap:10px; flex:1; min-width: 0; }
                #header-atv-titulo { font-weight:700; font-size:14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                #header-video-controls { display:flex; align-items:center; gap:10px; }
                #btn-voltar-video-header { background:rgba(255,255,255,0.15); border:none; color:white; width:32px; height:32px; border-radius:8px; cursor:pointer; display:flex; align-items:center; justify-content:center; }
                #btn-lampada-video { background:none; border:none; color:#eab308; width:36px; height:36px; cursor:pointer; display:none; align-items:center; justify-content:center; font-size: 22px; }
                #cronometro-video-box { background:rgba(255,255,255,0.2); padding:5px 12px; border-radius:8px; font-weight:800; font-size:12px; display: flex; align-items: center; gap: 5px; }

                /* Estilos Mobile (Apenas abaixo de 600px) */
                @media (max-width: 600px) {
                    #header-video-resolver { flex-direction: column; align-items: flex-start; gap: 10px; padding: 15px; }
                    #header-atv-titulo-container { width: 100%; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 8px; }
                    #header-atv-titulo { white-space: normal; font-size: 16px; overflow: visible; }
                    #header-video-controls { width: 100%; justify-content: space-between; }
                }
            </style>
            
            <div id="nav-questoes" style="display:flex; overflow-x:auto; margin-bottom:15px; padding-bottom:5px;"></div>
            <div id="render-pergunta"></div>
        </div>
    </div>`;
});