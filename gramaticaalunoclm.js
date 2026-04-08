window.Router.register('gramaticaalunoclm', async () => {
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
    const itensPorPaginaRecebidas = window.innerWidth <= 768 ? 7 : 9;
   const itensPorPaginaEnviadas = window.innerWidth <= 768 ? 7 : 9;

    // Funções de Bloqueio com Limpeza Automática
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

    // Ativa apenas quando entra na tela de Gramática
    ativarProtecao();

    const buscarDadosContexto = async () => {
        window.addEventListener('resize', () => {
            // Corrigido: Agora apenas usamos a lógica visual, sem tentar reatribuir a uma constante
        });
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
                    window.switchTabAluno('recebidas');
                }
            }
        } catch (e) { console.error("Erro ao carregar perfil:", e); }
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

    window.voltarParaLista = () => {
        if (modoVisualizacao) {
            executarSaida();
        } else {
            window.confirmarAcao("Deseja realmente sair? Seu progresso nesta tentativa será perdido.", executarSaida);
        }
    };

    const executarSaida = () => {
        if (intervaloCronometro) clearInterval(intervaloCronometro);
        
        // DESATIVA OS BLOQUEIOS PARA NÃO QUEBRAR OUTRAS TELAS
        desativarProtecao();

        atividadeSelecionada = null;
        respostasAluno = {};
        questaoAtualIndex = 0;

        document.getElementById('view-resolver').style.display = 'none';
        document.getElementById('main-view-aluno').style.display = 'block';
        
        if (modoVisualizacao) carregarEnviadas(); else carregarRecebidas();
    };

    window.switchTabAluno = async (tab) => {
        // Mata o "espião" antigo IMEDIATAMENTE antes de mudar de aba para limpar o console
        if (window.unsubscribeEnviadasGram) {
            try { window.unsubscribeEnviadasGram(); } catch(e) {}
            window.unsubscribeEnviadasGram = null;
        }

        document.querySelectorAll('.tab-btn-aluno').forEach(b => b.classList.remove('active'));
        document.getElementById(`btn-tab-${tab}`).classList.add('active');
        document.getElementById('pane-recebidas').style.display = tab === 'recebidas' ? 'block' : 'none';
        document.getElementById('pane-enviadas').style.display = tab === 'enviadas' ? 'block' : 'none';
        
        if (tab === 'recebidas') carregarRecebidas();
        else carregarEnviadas();
    };

   window.renderPaginacaoGram = (total, atual, tipo) => {
        if (total <= 1) return '';
        let botoes = '';
        for (let i = 1; i <= total; i++) {
            const isActive = parseInt(i) === parseInt(atual);
            botoes += `<button class="page-btn ${isActive ? 'active' : ''}" onclick="window.mudarPaginaGram${tipo}(${i})">${i}</button>`;
        }
        return `<div class="paginacao-wrap">${botoes}</div>`;
    };

    window.mudarPaginaGramRecebidas = (p) => { paginaAtualRecebidas = p; carregarRecebidas(); };
    window.mudarPaginaGramEnviadas = (p) => { paginaAtualEnviadas = p; carregarEnviadas(); };

    const carregarRecebidas = async () => {
        const container = document.getElementById('lista-recebidas');
        if (!container) return;

        container.innerHTML = '<div class="loader-container"><div class="spinner-modern"></div></div>';
        
        try {
            const qAtv = query(collection(db, "atividades_enviadas"), 
                where("semestre", "==", dadosTurmaAluno.semestre), 
                where("tipo", "==", "gramatica")
            );
            const snapAtv = await getDocs(qAtv);

            const qResp = query(collection(db, "respostas_alunos"), 
                where("alunoId", "==", String(dadosTurmaAluno.alunoId).trim())
            );
            const snapResp = await getDocs(qResp);
            
            window.snapRespGlobal = snapResp; 
            const respostasDocs = snapResp.docs.map(d => d.data());
            window.respondidasIdsGlobal = respostasDocs.map(r => String(r.atividadeId).trim());

            atividadesRecebidas = snapAtv.docs.map(d => ({ id: d.id, ...d.data() })).filter(atv => {
                const respostaId = String(atv.id).trim();
                const jaFez = window.respondidasIdsGlobal.includes(respostaId);
                
                if (!jaFez) return true;

                const minhaResp = respostasDocs.find(r => String(r.atividadeId).trim() === respostaId);
                const tEntrega = minhaResp?.dataEntrega?.seconds || 0;
                const tProf = atv.dataEnvio?.seconds || 0;

                // Se a data do professor for maior que a entrega do aluno, ela reaparece (fica amarela)
                return tProf > tEntrega;
            });

            atividadesRecebidas.sort((a, b) => (b.dataEnvio?.seconds || 0) - (a.dataEnvio?.seconds || 0));
            exibirCardsRecebidas();
        } catch (e) { 
            console.error("Erro ao carregar recebidas:", e);
            container.innerHTML = '<div class="empty-state">Erro ao carregar atividades.</div>'; 
        }
    };

    const exibirCardsRecebidas = () => {
        const container = document.getElementById('lista-recebidas');
        const respondidasIds = window.respondidasIdsGlobal || [];
        const snapResp = window.snapRespGlobal; 
        const limite = window.innerWidth <= 768 ? 7 : 9;

        const inicio = (paginaAtualRecebidas - 1) * limite;
        const fim = inicio + limite;
        const itensExibidos = atividadesRecebidas.slice(inicio, fim);
        const agora = new Date();

        container.innerHTML = itensExibidos.length ? itensExibidos.map(atv => {
            const dataLimite = atv.prazo ? new Date(atv.prazo + "T23:59:59") : null;
            const expirada = dataLimite && agora > dataLimite;
            const jaFez = respondidasIds.includes(String(atv.id).trim());

            // Lógica de Datas para Atividades Atualizadas (Plata4four Core)
            const respostaDoAluno = snapResp ? snapResp.docs.find(d => String(d.data().atividadeId).trim() === String(atv.id).trim()) : null;
            
            // Forçamos a captura dos segundos para evitar erro de objeto
            const tEntrega = (respostaDoAluno && respostaDoAluno.data().dataEntrega) ? (respostaDoAluno.data().dataEntrega.seconds || 0) : 0;
            const tProf = (atv.dataEnvio && atv.dataEnvio.seconds) ? atv.dataEnvio.seconds : 0;

            // Se o professor atualizou após a última entrega do aluno
            const houveAtualizacao = jaFez && (tProf > tEntrega);
            const corBorda = expirada ? '#cbd5e1' : (houveAtualizacao ? '#f59e0b' : '#003058');

            let acaoClique = expirada 
                ? "window.exibirAlertaMensagem('Prazo Encerrado', 'Esta atividade expirou.')" 
                : `window.confirmarInicioAtividade('${atv.id}')`;

           const isMobile = window.innerWidth <= 768;
            let dataFmt = 'Sem prazo';
            if (atv.prazo) {
                const [ano, mes, dia] = atv.prazo.split('-');
                dataFmt = isMobile ? `${dia}/${mes}` : `${dia}/${mes}/${ano}`;
            }
            const tituloTratado = (isMobile && atv.titulo && atv.titulo.length > 26) 
                ? atv.titulo.substring(0, 26) + '...' 
                : (atv.titulo || 'Atividade');

            return `
            <div class="card-premium-list ${expirada ? 'expirada' : ''}" style="background:#fff; padding: 6px 12px; border-radius:12px; margin-bottom:10px; display:flex; align-items: center; justify-content: space-between; gap: 10px; border-left:5px solid ${corBorda}; box-shadow:0 2px 5px rgba(0,0,0,0.05); cursor:pointer; width: 100%; box-sizing: border-box; min-height: 45px;" onclick="${acaoClique}">
                <div style="display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0;">
                    <h3 class="atv-titulo-list" style="margin: 0; font-size: 13px; color: ${houveAtualizacao ? '#f59e0b' : '#003058'}; font-weight: 700; ${expirada ? 'color:#94a3b8;' : ''} ${isMobile ? 'white-space: nowrap; overflow: hidden; text-overflow: ellipsis;' : 'white-space: normal; overflow: visible;'}">${tituloTratado}</h3>
                    ${houveAtualizacao ? '<span style="background:#f59e0b; color:white; font-size:8px; padding:2px 6px; border-radius:4px; font-weight:800; animation: pulse 2s infinite; flex-shrink: 0;">ATUALIZADA</span>' : ''}
                </div>
                <div style="display: flex; align-items: center; flex-shrink: 0; gap: 12px;">
                    <span style="font-size: 9px; background: ${corBorda}; color: #ffffff; padding: 3px 8px; border-radius: 4px; font-weight: 700; white-space: nowrap;">
                        ${dataFmt}
                    </span>
                    <i class="fa-solid ${expirada ? 'fa-circle-xmark' : 'fa-pen-to-square'}" style="color: ${corBorda}; font-size: 16px;"></i>
                </div>
            </div>`;
        }).join('') + window.renderPaginacaoGram(Math.ceil(atividadesRecebidas.length / (window.innerWidth <= 768 ? 7 : 9)), paginaAtualRecebidas, 'Recebidas')
        : '<div class="empty-state">Nenhuma atividade pendente.</div>';
    };

   let cacheEnviadasGram = null;

    const carregarEnviadas = async () => {
        const container = document.getElementById('lista-enviadas');
        if (!container) return;

        // Mata qualquer "espião" (listener) antigo IMEDIATAMENTE para limpar o console
        if (window.unsubscribeEnviadasGram) {
            try { window.unsubscribeEnviadasGram(); } catch(e) {}
            window.unsubscribeEnviadasGram = null;
        }

        if (cacheEnviadasGram) {
            atividadesEnviadas = cacheEnviadasGram;
            exibirCardsEnviadas();
            return;
        }

        container.innerHTML = '<div class="loader-container"><div class="spinner-modern"></div></div>';
        
        try {
            const fsm = window.fsMethods;
            // Busca direta e sem "espião" (getDocs em vez de onSnapshot)
            const q = query(
                collection(db, "respostas_alunos"), 
                where("alunoId", "==", String(dadosTurmaAluno.alunoId).trim()),
                where("tipo", "==", "gramatica")
            );

            const snap = await getDocs(q);
            atividadesEnviadas = snap.docs.map(docSnap => ({
                ...docSnap.data(),
                idResp: docSnap.id,
                titulo: docSnap.data().titulo || "Atividade de Gramática"
            }));

            // Ordenação manual para evitar erros de índice/limit no Firebase
            atividadesEnviadas.sort((a, b) => (b.dataEntrega?.seconds || 0) - (a.dataEntrega?.seconds || 0));
            
            // Limitamos a 30 manualmente para garantir performance na Plata4four
            atividadesEnviadas = atividadesEnviadas.slice(0, 30);

            cacheEnviadasGram = atividadesEnviadas;
            exibirCardsEnviadas();
        } catch (err) {
            console.error("Erro ao carregar Enviadas:", err);
            container.innerHTML = '<div class="empty-state">Erro ao carregar histórico.</div>';
        }
    };

   const exibirCardsEnviadas = () => {
        const container = document.getElementById('lista-enviadas');
        const pAtual = parseInt(paginaAtualEnviadas) || 1;
        const iPorPag = window.innerWidth <= 768 ? 7 : 9;
        
        const inicio = (pAtual - 1) * iPorPag;
        const fim = inicio + iPorPag;
        const itensExibidos = atividadesEnviadas.slice(inicio, fim);
        
        container.innerHTML = itensExibidos.length ? itensExibidos.map(atv => {
            const dataFmt = atv.dataEntrega ? new Date(atv.dataEntrega.seconds * 1000).toLocaleDateString('pt-BR') : '---';
            const tempoStr = String(atv.tempoGasto || "00:00:000");
            // Ajuste dinâmico: Corta em 26 apenas no Mobile, no Desktop aceita até 60
            // No Mobile (até 768px) trava em 26, no Desktop mostra o título completo
            const isMobile = window.innerWidth <= 768;
            const tituloTratado = (isMobile && atv.titulo && atv.titulo.length > 26) 
                ? atv.titulo.substring(0, 26) + '...' 
                : (atv.titulo || 'Atividade');
            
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
                    
                    <button class="btn-olho-revisao" onclick="window.revisarAtividade('${atv.idResp}')" style="background: #003058; border: none; width: 30px; height: 30px; border-radius: 8px; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: 0.2s;">
                        <i class="fa-solid fa-eye" style="font-size: 12px;"></i>
                    </button>
                </div>
            </div>`;
        }).join('') + window.renderPaginacaoGram(Math.ceil(atividadesEnviadas.length / (window.innerWidth <= 768 ? 7 : 9)), pAtual, 'Enviadas')
        : '<div class="empty-state">Sem histórico de atividades.</div>';
    };

    window.formatarTempoExterno = (msTotal) => {
        const mins = Math.floor(msTotal / 60000);
        const segs = Math.floor((msTotal % 60000) / 1000);
        const ms = Math.floor(msTotal % 1000);
        return `${mins.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}:${ms.toString().padStart(3, '0')}`;
    };

    const iniciarCronometroVisual = () => {
        if (intervaloCronometro) clearInterval(intervaloCronometro);
        const display = document.getElementById('tempo-cronometro');
        intervaloCronometro = setInterval(() => {
            const decorridoMs = Date.now() - tempoInicio;
            if(display) {
                const tempoCompleto = window.formatarTempoExterno(decorridoMs);
                display.innerText = tempoCompleto.slice(0, 5);
            }
        }, 50);
    };

    window.confirmarInicioAtividade = (id) => {
        const atv = atividadesRecebidas.find(a => a.id === id);
        if (!atv) return;

        if (atv.prazo) {
            const dataLimite = new Date(atv.prazo + "T23:59:59");
            if (new Date() > dataLimite) {
                window.exibirAlertaMensagem("Atenção", "Esta atividade expirou e não pode mais ser iniciada.");
                return;
            }
        }

        atividadeSelecionada = atv;
        document.getElementById('modal-aviso-cronometro').style.display = 'flex';
    };

    window.começarDeVez = () => {
        document.getElementById('modal-aviso-cronometro').style.display = 'none';
        
        respostasAluno = {}; 
        questaoAtualIndex = 0; 
        modoVisualizacao = false; 
        tempoInicio = Date.now();

        document.getElementById('main-view-aluno').style.display = 'none';
        document.getElementById('view-resolver').style.display = 'block';
        document.getElementById('header-atv-titulo').innerText = atividadeSelecionada.titulo;
        document.getElementById('cronometro-container').style.display = 'block';
        
        iniciarCronometroVisual();
        window.irParaQuestao(0);

        // COLE AQUI:
        const btnExp = document.getElementById('btn-explicacao-aluno');
        if (btnExp) {
            btnExp.style.display = atividadeSelecionada.explicacao ? 'flex' : 'none';
        }
        
        window.mostrarExplicacaoVideo = () => {
            const corpo = document.getElementById('corpo-explicacao-aluno');
            if (corpo && atividadeSelecionada.explicacao) {
                const textoFormatado = atividadeSelecionada.explicacao.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                corpo.innerHTML = textoFormatado;
                document.getElementById('modal-explicacao-aluno').style.display = 'flex';
            }
        };
    };

    window.mostrarTextoAtividade = () => {
        const modal = document.getElementById('modal-texto-aluno');
        document.getElementById('m-texto-titulo').innerText = atividadeSelecionada.tituloTextoContexto || "Texto Base";
        document.getElementById('m-texto-body').innerText = atividadeSelecionada.textoContexto || "";
        const imgC = document.getElementById('m-texto-img');
        if(atividadeSelecionada.fotoTextoContexto) {
            // Ajustado para ocupar 100% da largura no mobile e crescer proporcionalmente
            imgC.innerHTML = `<img src="${atividadeSelecionada.fotoTextoContexto}" style="display: block; margin: 0 auto 20px auto; width: 100%; max-width: 500px; height: auto; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.15); object-fit: contain;">`;
            imgC.style.display = 'block';
        } else imgC.style.display = 'none';
        modal.style.display = 'flex';
    };

    window.fecharTextoAtividade = () => document.getElementById('modal-texto-aluno').style.display = 'none';

    window.irParaQuestao = (idx) => {
        questaoAtualIndex = idx;
        const q = atividadeSelecionada.questoes[idx];
        const isMobile = window.innerWidth <= 600;
        let navHtml = '';

if (isMobile) {
            const headerTitle = document.getElementById('header-atv-titulo');
            if (headerTitle) { headerTitle.style.whiteSpace = 'normal'; }
            
            const cronoContainer = document.getElementById('cronometro-container');

            // Cria o botão de olho apenas uma vez
            if (cronoContainer && !document.getElementById('btn-olho-mobile')) {
                const btnOlho = document.createElement('button');
                btnOlho.id = 'btn-olho-mobile';
                btnOlho.innerHTML = '<i class="fa-solid fa-eye"></i>';
                btnOlho.style.cssText = "background:rgba(255,255,255,0.2); border:none; color:white; width:36px; height:36px; border-radius:8px; cursor:pointer; display:flex; align-items:center; justify-content:center; flex-shrink:0;";
                btnOlho.onclick = window.mostrarTextoAtividade;
                cronoContainer.parentNode.insertBefore(btnOlho, cronoContainer);
            }

            // Garante que o botão de explicação oficial (lâmpada) apareça se houver conteúdo
            const btnExpOficial = document.getElementById('btn-explicacao-aluno');
            if (btnExpOficial) {
                btnExpOficial.style.display = atividadeSelecionada.explicacao ? 'flex' : 'none';
            }

            const questoesM = atividadeSelecionada.questoes;
            let primeiraLinha = '<div style="display:flex; gap:6px; margin-bottom:8px; justify-content:center; width:100%;">';
            let segundaLinha = '<div style="display:flex; gap:6px; justify-content:center; width:100%;">';
            
            questoesM.forEach((_, i) => {
                const btnHtml = `<button onclick="window.irParaQuestao(${i})" class="g-btn-pill ${i === idx ? 'active' : ''} ${respostasAluno[i] ? 'respondida' : ''}">${i + 1}</button>`;
                if (i < 5) primeiraLinha += btnHtml;
                else segundaLinha += btnHtml;
            });
            
            primeiraLinha += '</div>';
            segundaLinha += '</div>';
            navHtml = `<div style="display:flex; flex-direction:column; width:100%;">${primeiraLinha}${segundaLinha}</div>`;
        } else {
            navHtml += `<button onclick="window.mostrarTextoAtividade()" class="g-btn-pill btn-olho-texto-nav"><i class="fa-solid fa-eye"></i></button>`;
            navHtml += atividadeSelecionada.questoes.map((_, i) => `
                <button onclick="window.irParaQuestao(${i})" class="g-btn-pill ${i === idx ? 'active' : ''} ${respostasAluno[i] ? 'respondida' : ''}">${i + 1}</button>
            `).join('');
        }
        
        const navContainer = document.getElementById('nav-questoes');
        navContainer.innerHTML = navHtml;
        if (isMobile) navContainer.style.display = 'block';

        const midiaHtml = q.imagem ? `<div class="col-foto-questao"><img src="${q.imagem}" class="img-questao-render"></div>` : '';
document.getElementById('render-pergunta').innerHTML = `
            <div style="${isMobile ? 'display: block; width: 100%; max-width: 500px; margin: 0 auto; box-sizing: border-box; padding: 0 10px; position: relative; top: 0; min-height: 520px;' : ''}">
                
                <div class="box-enunciado-render" style="background:#fff; border:2px solid #f1f5f9; border-radius:15px; padding:15px; margin-bottom:15px; box-shadow: 0 4px 10px rgba(0,0,0,0.03); width: 100%; box-sizing: border-box; min-height: 90px; display: flex; align-items: flex-start;">
                    <div class="texto-enunciado-render" style="color: #003058; font-size: 16px; font-weight: 800; line-height: 1.2; text-align: left; margin: 0; padding: 0; width: 100%; display: block; white-space: normal;">
                        ${q.enunciado.trim()}
                    </div>
                </div>

                <div class="container-questao-corpo ${q.imagem ? 'layout-com-foto' : 'layout-sem-foto'}" style="${isMobile ? 'display: block; width: 100%; min-height: 330px;' : ''}">
                    ${q.imagem ? `<div class="col-foto-questao" style="${isMobile ? 'width: 100%; text-align: center; margin-bottom: 15px; min-height: 200px;' : ''}"><img src="${q.imagem}" class="img-questao-render" style="border: none; border-radius: 15px; width: 100%; height: auto; object-fit: contain;"></div>` : ''}
                    
                    <div class="col-opcoes-questao" style="width: 100%; display: flex; flex-direction: column; gap: 10px;">
                        <div class="opcoes-lista">
                            ${['A', 'B', 'C'].map(letra => {
                                let extra = '';
                                if (modoVisualizacao) {
                                    const marcouEsta = respostasAluno[idx] === letra;
                                    const ehCorreta = letra === q.correta;
                                    if (ehCorreta) extra = 'correta-view';
                                    else if (marcouEsta) extra = 'errada-view';
                                } else if (respostasAluno[idx] === letra) {
                                    extra = 'selected';
                                }
                                return `
                                    <div class="opcao-card ${extra}" style="${isMobile ? 'border-radius: 15px; margin-bottom: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.03);' : ''}" onclick="${modoVisualizacao ? '' : `window.setResp(${idx}, '${letra}')`}">
                                        <div class="letra-indicador">${letra}</div>
                                        <div style="flex:1;"><div class="texto-opcao" style="font-weight: 600;">${q.opcoes[letra]}</div></div>
                                    </div>`;
                            }).join('')}
                        </div>
                    </div>
                </div>

                <div class="container-navegacao-setas" style="${isMobile ? 'margin-top: 30px; justify-content: center; gap: 80px; width: 100%;' : ''}">
                    <button class="btn-seta-nav" onclick="window.questaoAnterior()" ${idx === 0 ? 'disabled' : ''}>
                        <i class="fa-solid fa-chevron-left"></i>
                    </button>
                    <button class="btn-seta-nav" onclick="window.proximaQuestao()" ${idx === atividadeSelecionada.questoes.length - 1 ? 'disabled' : ''}>
                        <i class="fa-solid fa-chevron-right"></i>
                    </button>
                </div>

                ${!modoVisualizacao && idx === atividadeSelecionada.questoes.length - 1 ? `
                    <div style="width: 100%; max-width: 360px; margin-top: 20px;">
                        <button class="btn-acao-enviar" style="width: 100%; height: 55px; border-radius: 15px;" onclick="window.finalizarAtividade()">ENVIAR ATIVIDADE</button>
                    </div>
                ` : ''}
            </div>`;
    };

    window.questaoAnterior = () => { if(questaoAtualIndex > 0) window.irParaQuestao(questaoAtualIndex - 1); };
    window.proximaQuestao = () => { if(questaoAtualIndex < atividadeSelecionada.questoes.length - 1) window.irParaQuestao(questaoAtualIndex + 1); };

    window.revisarAtividade = async (idResp) => {
        const atv = atividadesEnviadas.find(a => a.idResp === idResp);
        if(!atv) return;

        // Lazy Loading: Só busca os dados pesados (questões/texto) se o aluno clicar no olho
        if (!atv.dadosOriginais) {
            const btnClicado = event.currentTarget;
            const htmlAnterior = btnClicado.innerHTML;
            btnClicado.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
            btnClicado.disabled = true;

            try {
                const snapOrig = await getDoc(doc(db, "atividades_enviadas", atv.atividadeId));
                if (snapOrig.exists()) {
                    atv.dadosOriginais = { id: snapOrig.id, ...snapOrig.data() };
                }
            } catch (e) {
                console.error("Erro ao recuperar atividade:", e);
                window.exibirAlertaMensagem("Erro", "Não foi possível carregar os detalhes da atividade.");
            }
            
            btnClicado.innerHTML = htmlAnterior;
            btnClicado.disabled = false;
        }

        // Se deu tudo certo ou já tínhamos os dados, abre a tela de resolução em modo visualização
            if(atv.dadosOriginais) {
            atividadeSelecionada = atv.dadosOriginais; 
            respostasAluno = atv.respostas; 
            modoVisualizacao = true;
            document.getElementById('main-view-aluno').style.display = 'none';
            document.getElementById('view-resolver').style.display = 'block';
            document.getElementById('header-atv-titulo').innerText = "Revisão";
            document.getElementById('cronometro-container').style.display = 'none';
            window.irParaQuestao(0);

            // COLE AQUI:
            const btnExp = document.getElementById('btn-explicacao-aluno');
            if (btnExp) btnExp.style.display = atividadeSelecionada.explicacao ? 'flex' : 'none';
        }    };

   window.setResp = (idx, letra) => { 
        // Garante que a resposta seja salva no índice correto da questão atual
        respostasAluno[idx] = letra; 
        
        // Renderiza apenas a questão atual para confirmar visualmente a marcação
        window.irParaQuestao(idx); 
    };

    window.finalizarAtividade = () => {
        const respondidas = Object.keys(respostasAluno).length;
        const total = atividadeSelecionada.questoes.length;
        
        if (respondidas < total) {
            window.exibirAlertaMensagem("Atenção", `Você respondeu ${respondidas} de ${total} questões. Responda todas antes de enviar.`);
            return;
        }

        window.confirmarAcao("Deseja finalizar e enviar suas respostas?", enviarDadosFinais);
    };

    const enviarDadosFinais = async () => {
        const loader = document.querySelector('.btn-acao-enviar');
        
        // Trava de segurança imediata (Vibe Coder Protection)
        if (loader && loader.disabled) return;
        if (loader) {
            loader.disabled = true;
            loader.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ENVIANDO...';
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

           const qExistente = query(
                collection(db, "respostas_alunos"),
                where("alunoId", "==", String(dadosTurmaAluno.alunoId).trim()),
                where("atividadeId", "==", String(atividadeSelecionada.id).trim())
            );
            const snapExistente = await getDocs(qExistente);

            const dadosResposta = {
                alunoId: String(dadosTurmaAluno.alunoId).trim(),
                atividadeId: String(atividadeSelecionada.id).trim(),
                titulo: String(atividadeSelecionada.titulo || "Atividade de Gramática").trim(),
                tipo: "gramatica",
                tipoAtividade: "gramatica",
                nota: notaFinal,
                tempoGasto: tempoFormatado,
                semestre: dadosTurmaAluno.semestre,
                respostas: respostasAluno,
                dataEntrega: serverTimestamp()
            };

            if (!snapExistente.empty) {
                const docId = snapExistente.docs[0].id;
                const { updateDoc } = window.fsMethods;
                // Atualiza a resposta existente com novos dados e novo timestamp de entrega
                await updateDoc(doc(db, "respostas_alunos", docId), {
                    ...dadosResposta,
                    dataEntrega: serverTimestamp()
                });
            } else {
                // Cria uma nova resposta caso não exista
                await addDoc(collection(db, "respostas_alunos"), dadosResposta);
            }
            
            // Força a atualização dos dados locais após o envio para limpar a aba recebidas
            await carregarRecebidas();

            // Reset do botão para evitar travamento em envios subsequentes
            if (loader) {
                loader.disabled = false;
                loader.innerHTML = 'ENVIAR ATIVIDADE';
            }

            document.getElementById('resultado-nota-valor').innerText = notaFinal;
            document.getElementById('resultado-tempo-valor').innerText = tempoFormatado.slice(0, 5);
            document.getElementById('modal-resultado-nota').style.display = 'flex';

        } catch (e) {
            console.error("Erro ao salvar respostas:", e);
            window.exibirAlertaMensagem("Erro", "Não conseguimos entregar sua atividade. Verifique sua conexão.");
            const loader = document.querySelector('.btn-acao-enviar');
            if(loader) {
                loader.disabled = false;
                loader.innerText = 'ENVIAR ATIVIDADE';
            }
        }
    };

    window.fecharEIrParaEnviadas = () => {
        document.getElementById('modal-resultado-nota').style.display = 'none';
        document.getElementById('view-resolver').style.display = 'none';
        document.getElementById('main-view-aluno').style.display = 'block';
        window.switchTabAluno('enviadas');
    };


    window.mostrarExplicacaoGram = () => {
        const corpo = document.getElementById('corpo-explicacao-aluno');
        if (corpo && atividadeSelecionada.explicacao) {
            // Converte **texto** em negrito HTML
            const textoFormatado = atividadeSelecionada.explicacao.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
            
            // Usamos innerHTML para que as tags <strong> sejam renderizadas
            corpo.innerHTML = textoFormatado;
            document.getElementById('modal-explicacao-aluno').style.display = 'flex';
        }
    };

    setTimeout(buscarDadosContexto, 300);

    return `
    <style>
        .gram-aluno-wrapper { padding: 12px; font-family: 'Inter', sans-serif; background: transparent; }
        @media (max-width: 768px) {
            .gram-aluno-wrapper { display: flex; flex-direction: column; align-items: flex-start; }
            #main-view-aluno { display: flex; flex-direction: column; align-items: flex-start; text-align: left; width: 100%; }
            #pane-recebidas, #pane-enviadas { margin-top: 8px; }
            .tabs-header-wrapper { justify-content: flex-start !important; gap: 10px; border-bottom: 1px solid #e2e8f0; width: 100%; }
            .tab-btn-aluno { flex: none; text-align: left; font-size: 13px; padding: 10px 5px; flex: 1; }
            #pane-recebidas, #pane-enviadas { width: 100%; }
            .card-premium-list { flex-direction: row !important; width: 100% !important; max-width: none !important; box-sizing: border-box; padding: 6px 12px !important; min-height: 45px !important; align-items: center !important; justify-content: space-between !important; }
            .atv-titulo-list { font-size: 13px !important; }
        }
        .card-premium-list.expirada { opacity: 0.6; cursor: not-allowed !important; border-left-color: #cbd5e1; }
        .atv-titulo-list { margin:0; font-size:14px; color:#003058; font-weight:700; }
        .atv-sub-list { font-size:11px; color:#64748b; margin-top:5px; }
        
        .loader-container { display: flex; justify-content: center; padding: 40px; }
        .spinner-modern { width: 40px; height: 40px; border: 4px solid #f1f5f9; border-top: 4px solid #003058; border-radius: 50%; animation: spin 0.8s linear infinite; }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }

        @media (min-width: 769px) {
            #pane-recebidas, #pane-enviadas {
                position: relative;
                min-height: 540px; 
            }
            .paginacao-wrap {
                display: flex;
                justify-content: center;
                gap: 8px;
                position: absolute;
                bottom: -5px;
                left: 0;
                right: 0;
                height: 40px;
            }
        }
        @media (max-width: 768px) {
            .paginacao-wrap { display: flex; justify-content: center; gap: 8px; margin-top: 20px; padding-bottom: 20px; }
        }
        .page-btn { padding: 8px 14px; border: 1px solid #e2e8f0; background: #fff; border-radius: 8px; cursor: pointer; font-weight: 700; color: #003058; transition: 0.2s; }
        .page-btn.active { background: #003058 !important; color: #fff !important; border-color: #003058 !important; }
        .page-btn:hover:not(.active) { background: #f1f5f9; }

        .header-resolver-top { display:flex; align-items:center; background:#003058; padding:10px 15px; border-radius:12px; margin-bottom:12px; color:#fff; gap:15px; }
        .btn-voltar-topo { background: rgba(255,255,255,0.15); border: none; color: #fff; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: 0.2s; }
        .btn-voltar-topo:hover { background: rgba(255,255,255,0.25); }
        .header-resolver-titulo { font-size:14px; font-weight:700; flex:1; line-height: 1.2; padding-right: 5px; }
        .cronometro-box { font-size:12px; background:rgba(255,255,255,0.2); padding:5px 10px; border-radius:8px; font-weight: 700; }
        
        .box-enunciado-render { background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:15px; margin-bottom:12px; }
        .texto-enunciado-render { color:#1e293b; font-weight:600; font-size:14px; line-height:1.5; white-space:pre-wrap; }
        
        .container-questao-corpo { display:flex; gap:12px; }
        .col-opcoes-questao { flex:1.2; width:100%; }
        .col-foto-questao { flex:0.8; }
        .img-questao-render { width:100%; max-height:220px; border-radius:8px; object-fit:contain; border:1px solid #e2e8f0; background:#fff; }
        
        .opcoes-lista { display:flex; flex-direction:column; gap:8px; }
        .opcao-card { display:flex; align-items:center; padding:12px; background:#fff; border:2px solid #f1f5f9; border-radius:10px; cursor:pointer; font-size:13px; }
        .opcao-card.selected { border-color:#003058; background:#f0f7ff; }
        .opcao-card.correta-view { border-color:#10b981; background:#ecfdf5; }
        .opcao-card.correta-view .letra-indicador { background:#10b981; color:#fff; border-color:#10b981; }
        .opcao-card.errada-view { border-color:#ef4444; background:#fef2f2; }
        .opcao-card.errada-view .letra-indicador { background:#ef4444; color:#fff; border-color:#ef4444; }
        .feedback-msg { font-size: 10px; font-weight: 700; margin-top: 4px; text-transform: uppercase; display: flex; align-items: center; gap: 5px; }
        .correta-view .feedback-msg { color: #059669; }
        .errada-view .feedback-msg { color: #dc2626; }
        .letra-indicador { font-weight:900; background:#f1f5f9; width:26px; height:26px; border-radius:50%; display:flex; align-items:center; justify-content:center; margin-right:10px; font-size:11px; color:#003058; border:1px solid #e2e8f0; flex-shrink:0; }

        .nav-questoes-container { display:flex; gap:6px; margin-bottom:12px; overflow-x:auto; padding-bottom:5px; align-items: center; }
        .g-btn-pill { min-width:34px; height:34px; border-radius:8px; border:1px solid #e2e8f0; background:#fff; font-weight:700; cursor:pointer; }
        .g-btn-pill.active { background:#003058; color:#fff; }
        .g-btn-pill.respondida:not(.active) { background:#e2e8f0; }

        .container-navegacao-setas { display: flex; justify-content: center; align-items: center; gap: 40px; margin-top: 15px; }
        .btn-seta-nav { background: #fff; border: 1px solid #e2e8f0; width: 45px; height: 45px; border-radius: 50%; color: #003058; font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); }
        .btn-seta-nav:disabled { opacity: 0.3; cursor: not-allowed; }

        .container-acoes-rodape { display:flex; justify-content:flex-end; margin-top:15px; }
        .btn-acao-enviar { background:#003058; color:#fff; border:none; height:46px; border-radius:12px; font-weight:700; cursor:pointer; padding: 0 25px; box-shadow: 0 4px 6px rgba(0,48,88,0.2); }

        .modal-aluno { position:fixed; inset:0; background:rgba(0,48,88,0.4); backdrop-filter: blur(6px); display:none; align-items:center; justify-content:center; padding:20px; z-index:9999; }
        /* Modal padrão (Confirmar início, alertas, etc) */
        .modal-content-aluno { background:#fff; width:100%; max-width:380px; border-radius:24px; padding:30px; text-align:center; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1); }

        /* Modal específico da Explicação */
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

        @media (min-width: 1024px) {
            .modal-explicacao-premium { max-width: 650px; padding: 35px; }
            .corpo-scroll-gram { overflow-y: visible; }
        }

        @media (max-width: 1023px) {
            .modal-explicacao-premium { max-height: 85vh; overflow: hidden; }
            .corpo-scroll-gram { overflow-y: auto; flex-grow: 1; -webkit-overflow-scrolling: touch; }
        }
        .tab-btn-aluno { padding:10px 15px; border:none; background:none; font-weight:700; color:#94a3b8; cursor:pointer; }
        .tab-btn-aluno.active { color:#003058; border-bottom:3px solid #003058; }
       .card-premium-list.enviada {
        background: #fff; padding: 15px; border-radius: 12px; margin-bottom: 10px; display: flex; align-items: center; border-left: 5px solid #003058;box-shadow: 0 2px 5px rgba(0,0,0,0.05);}
        .btn-olho-revisao {background: #f1f5f9; border: none; width: 38px; height: 38px;border-radius: 10px;color: #003058;cursor: pointer;display: flex;align-items: center;justify-content: center; transition: 0.2s;}
        .btn-olho-revisao:hover {background: #e2e8f0;}
        .nota-badge-circular {width: 38px; height: 38px; border-radius: 50%;background: #003058;color: #fff;display: flex;align-items: center;justify-content: center;font-size: 13px;font-weight: 900;box-shadow: 0 2px 4px rgba(0,48,88,0.2);}

        .resultado-score-circle { width: 100px; height: 100px; border-radius: 50%; background: #f0f7ff; border: 5px solid #003058; display: flex; flex-direction: column; align-items: center; justify-content: center; margin: 0 auto 20px auto; }
        .score-num { font-size: 32px; font-weight: 900; color: #003058; line-height: 1; }
        .score-label { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }

        @media (max-width: 600px) { 
            .container-questao-corpo { flex-direction: column !important; align-items: center; width: 100%; }
            .container-questao-corpo.layout-com-foto { flex-direction: column-reverse !important; } 
            .col-opcoes-questao { width: 100%; max-width: 100% !important; }
            .img-questao-render { max-height: 250px !important; width: 100% !important; border-radius: 15px; }
            .btn-acao-enviar { width: 100%; height: 55px; font-size: 16px; }
            .nav-questoes-container { justify-content: center !important; padding: 10px 0; }
            .g-btn-pill { min-width: 40px; height: 40px; font-size: 14px; }
            .opcao-card { padding: 15px; min-height: 55px; width: 100%; box-sizing: border-box; }
        }
        
        @keyframes pulse {
            0% { opacity: 1; }
            50% { opacity: 0.5; }
            100% { opacity: 1; }
        }

    </style>

    <div class="gram-aluno-wrapper">
        <div id="modal-confirmacao-moderno" class="modal-aluno" style="z-index: 10000;">
            <div class="modal-content-aluno">
                <div style="font-size:35px; color:#003058; margin-bottom:15px;"><i class="fa-solid fa-circle-question"></i></div>
                <h2 style="color:#003058; font-size:18px; margin-bottom:10px; font-weight:800;">Confirmação</h2>
                <p id="confirm-msg" style="color:#64748b; font-size:14px; margin-bottom:25px; line-height:1.5;"></p>
                <div style="display:flex; gap:10px;">
                    <button onclick="document.getElementById('modal-confirmacao-moderno').style.display='none'" style="flex:1; background:#f1f5f9; color:#64748b; border:none; height:46px; border-radius:12px; font-weight:700; cursor:pointer;">CANCELAR</button>
                    <button onclick="window.confirmCallback()" style="flex:1; background:#003058; color:#fff; border:none; height:46px; border-radius:12px; font-weight:700; cursor:pointer;">CONFIRMAR</button>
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

        <div id="modal-resultado-nota" class="modal-aluno" style="z-index: 10002;">
            <div class="modal-content-aluno">
                <div style="font-size:40px; color:#003058; margin-bottom:10px;"><i class="fa-solid fa-trophy"></i></div>
                <h2 style="color:#003058; font-size:22px; margin-bottom:5px; font-weight:800;">Atividade Concluída!</h2>
                <p style="color:#64748b; font-size:13px; margin-bottom:20px;">Suas respostas foram enviadas com sucesso.</p>
                
                <div class="resultado-score-circle">
                    <span class="score-num" id="resultado-nota-valor">0.0</span>
                    <span class="score-label">Sua Nota</span>
                </div>

                <div style="background:#f8fafc; padding:10px; border-radius:12px; margin-bottom:25px;">
                    <span style="color:#64748b; font-size:12px;">Tempo de resolução: </span>
                    <strong style="color:#003058; font-size:12px;" id="resultado-tempo-valor">00:00</strong>
                </div>

                <button onclick="window.fecharEIrParaEnviadas()" style="width:100%; background:#003058; color:#fff; border:none; height:50px; border-radius:15px; font-weight:700; cursor:pointer; font-size:15px;">VER MEU HISTÓRICO</button>
            </div>
        </div>

        <div id="modal-aviso-cronometro" class="modal-aluno">
            <div class="modal-content-aluno">
                <div style="font-size:35px; color:#003058; margin-bottom:15px;"><i class="fa-solid fa-stopwatch"></i></div>
                <h2 style="color:#003058; font-size:20px; margin-bottom:10px; font-weight:800;">Tudo pronto?</h2>
                <p style="color:#64748b; font-size:14px; margin-bottom:25px; line-height:1.5;">Ao iniciar, seu tempo de resolução será contabilizado para o professor.</p>
                <button class="btn-acao-enviar" style="width:100%;" onclick="window.começarDeVez()">INICIAR ATIVIDADE</button>
                <button onclick="document.getElementById('modal-aviso-cronometro').style.display='none'" style="background:none; border:none; color:#94a3b8; margin-top:15px; font-weight:600; cursor:pointer;">Agora não</button>
            </div>
        </div>

        <div id="modal-texto-aluno" class="modal-aluno" onclick="if(event.target===this) window.fecharTextoAtividade()">
            <div class="modal-content-aluno" style="max-height:85vh; overflow-y:auto; text-align:left; max-width:550px;">
                <h3 id="m-texto-titulo" style="color:#003058; margin-bottom:15px; text-align: center;"></h3>
                <div id="m-texto-img"></div>
                <div id="m-texto-body" style="font-size:14px; line-height:1.6; color:#475569; white-space:pre-wrap;"></div>
                <button class="btn-acao-enviar" style="width:100%; margin-top:20px; background:#f1f5f9; color:#003058; border: 1px solid #cbd5e1; box-shadow:none;" onclick="window.fecharTextoAtividade()">VOLTAR À QUESTÃO</button>
            </div>
        </div>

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

                <div class="corpo-scroll-gram" style="background: white; padding: 20px; border-radius: 12px; border: 1px inset #fef08a; margin-bottom: 20px;">
                   <div id="corpo-explicacao-aluno" style="color:#713f12; font-size:15px; line-height:1.6; text-align:left; white-space:pre-wrap; font-weight: 500;"></div>
                </div>

                <div style="flex-shrink: 0;">
                    <button onclick="document.getElementById('modal-explicacao-aluno').style.display='none'" style="width:100%; background:#eab308; color:#fff; border:none; height:48px; border-radius:12px; font-weight:800; cursor:pointer; font-size: 14px; box-shadow: 0 4px 0 #ca8a04;">
                        FECHAR EXPLICAÇÃO
                    </button>
                </div>
            </div>
        </div>

        <div id="main-view-aluno">
            <h1 style="color:#003058; font-size:24px; font-weight:900; margin-bottom: 2px; width: 100%;">Gramática</h1>
            <p style="color:#94a3b8; font-size:14px; margin-bottom: 20px; width: 100%;">Pratique seus conhecimentos gramaticais</p>
            
            <div class="tabs-header-wrapper" style="display:flex; border-bottom:1px solid #e2e8f0; margin-bottom:15px; width: 100%;">
                <button id="btn-tab-recebidas" class="tab-btn-aluno" onclick="window.switchTabAluno('recebidas')">Recebidas</button>
                <button id="btn-tab-enviadas" class="tab-btn-aluno" onclick="window.switchTabAluno('enviadas')">Enviadas</button>
            </div>

            <div id="pane-recebidas" style="width: 100%;">
                <div id="lista-recebidas"></div>
            </div>
            
            <div id="pane-enviadas" style="display:none; width: 100%;">
                <div id="lista-enviadas"></div>
            </div>
        </div>

       <div id="view-resolver" style="display:none;">
            <div class="header-resolver-top" style="flex-direction: column; align-items: flex-start; gap: 10px; padding: 15px;">
                <div id="header-atv-titulo" class="header-resolver-titulo" style="width: 100%; font-size: 16px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 8px; margin-bottom: 2px;"></div>
                <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 10px;">
                    <button class="btn-voltar-topo" onclick="window.voltarParaLista()"><i class="fa-solid fa-arrow-left"></i></button>
                    <div style="display: flex; align-items: center; gap: 8px;">
                    <button id="btn-explicacao-aluno" onclick="window.mostrarExplicacaoGram()" style="background:none; border:none; color:#eab308; width:36px; height:36px; cursor:pointer; display:none; align-items:center; justify-content:center; flex-shrink:0; transition:0.2s; font-size: 22px; filter: drop-shadow(0 0 5px rgba(234,179,8,0.2));">
                        <i class="fa-solid fa-lightbulb"></i>
                    </button>
                    <div class="cronometro-box" id="cronometro-container"><span id="tempo-cronometro">00:00</span></div>
                </div>
                </div>
            </div>
            <div id="nav-questoes" class="nav-questoes-container"></div>
            <div id="render-pergunta"></div>
        </div>
    </div>`;
});