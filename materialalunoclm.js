// Variáveis persistentes fora do Router para evitar novas leituras ao trocar de aba
window.cacheMateriaisAluno = window.cacheMateriaisAluno || null;
window.unsubscribeMateriaisAluno = window.unsubscribeMateriaisAluno || null;

window.Router.register('materialalunoclm', async () => {
    const db = window.db;
    const { collection, query, where, doc, getDoc, onSnapshot } = window.fsMethods;
    const auth = window.authMethods.getAuth();
    const userLogado = auth.currentUser;

    // Inicializa a página atual se não existir
    window.paginaAtualMateriaisAluno = window.paginaAtualMateriaisAluno || 1;

    // --- RENDERIZAÇÃO DA LISTA ---
    window.renderizarListaMateriaisAluno = () => {
        const container = document.getElementById('lista-materiais-aluno-dados');
        if (!container) return;

        const todosMateriais = window.cacheMateriaisAluno || [];

        if (todosMateriais.length === 0) {
            container.innerHTML = `
                <div style="text-align:center; padding:60px 20px; background:#fff; border-radius:20px; border:1px dashed #e2e8f0;">
                    <i class="fa-solid fa-folder-open" style="font-size:3rem; color:#cbd5e1; margin-bottom:15px;"></i>
                    <p style="color:#64748b; font-weight:600;">Nenhum material disponível para sua turma no momento.</p>
                </div>`;
            return;
        }

        const isMobile = window.innerWidth < 1024;
        // AJUSTE: 5 itens para mobile, 7 para desktop
        const itensPorPagina = isMobile ? 5 : 7; 
        const totalPaginas = Math.ceil(todosMateriais.length / itensPorPagina);
        
        if (window.paginaAtualMateriaisAluno > totalPaginas) window.paginaAtualMateriaisAluno = totalPaginas;

        const inicio = (window.paginaAtualMateriaisAluno - 1) * itensPorPagina;
        const itensPagina = todosMateriais.slice(inicio, inicio + itensPorPagina);

        let htmlCards = itensPagina.map(m => {
            // Tenta pegar a extensão do nomeArquivo ou da URL como plano B
            const nomeParaExt = m.nomeArquivo || m.arquivoUrl || "";
            const ext = nomeParaExt.split('?')[0].split('.').pop().toLowerCase();
            
            let iconStyle = { label: 'FILE', color: '#64748b', bg: '#f1f5f9', icon: 'fa-file' };

           // Identifica se é link pelo tipo ou pela extensão simulada (website.html)
            if (m.tipoArquivo === 'link' || ext === 'html') iconStyle = { label: 'LINK', color: '#003058', bg: '#e0f2fe', icon: 'fa-globe' };
            else if (ext === 'pdf') iconStyle = { label: 'PDF', color: '#e11d48', bg: '#fff1f2', icon: 'fa-file-lines' };
            else if (['doc', 'docx'].includes(ext)) iconStyle = { label: 'WORD', color: '#2563eb', bg: '#eff6ff', icon: 'fa-file-word' };
            else if (['xls', 'xlsx', 'csv'].includes(ext)) iconStyle = { label: 'EXCEL', color: '#16a34a', bg: '#f0fdf4', icon: 'fa-file-excel' };
            else if (['ppt', 'pptx'].includes(ext)) iconStyle = { label: 'PPT', color: '#ea580c', bg: '#fff7ed', icon: 'fa-file-powerpoint' };
            else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) iconStyle = { label: 'IMG', color: '#8b5cf6', bg: '#f5f3ff', icon: 'fa-file-image' };
            else if (['mp3', 'wav', 'ogg'].includes(ext)) iconStyle = { label: 'AUDIO', color: '#0ea5e9', bg: '#f0f9ff', icon: 'fa-file-audio' };
            else if (['mp4', 'mov', 'avi'].includes(ext)) iconStyle = { label: 'VIDEO', color: '#f43f5e', bg: '#fff1f2', icon: 'fa-file-video' };

            return `
            <div class="card-material-item" style="height: auto; min-height: 65px; padding: 10px 15px;">
                <div class="card-material-info-container" style="flex: 1;">
                    <div class="card-material-icon-box" style="background: ${iconStyle.bg}; color: ${iconStyle.color}; border: 1px solid ${iconStyle.color}33; padding: 5px; min-width: 42px; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 8px;">
                        <i class="fa-solid ${iconStyle.icon}" style="font-size: 15px; margin-bottom: 2px;"></i>
                        <span style="font-size: 8px; font-weight: 900; letter-spacing: 0.5px;">${iconStyle.label}</span>
                    </div>
                    <div class="card-material-text" style="overflow: visible; white-space: normal;">
                        <h3 style="margin: 0; white-space: normal; overflow: visible; text-overflow: clip; line-height: 1.3;">${m.titulo || 'Sem Título'}</h3>
                    </div>
                </div>
                <div class="card-material-actions">
                    <span class="badge-semestre">${m.semestre || 'Geral'}</span>
                    <a href="${m.arquivoUrl}" target="_blank" class="btn-download-material" ${m.tipoArquivo === 'file' ? `download="${m.nomeArquivo || 'arquivo'}"` : ''}>
                        <i class="fa-solid ${m.tipoArquivo === 'file' ? 'fa-download' : 'fa-arrow-up-right-from-square'}"></i> 
                        <span class="btn-text">${m.tipoArquivo === 'file' ? 'BAIXAR' : 'ACESSAR'}</span>
                    </a>
                </div>
            </div>`;
        }).join('');

        let htmlPaginacao = '';
        if (totalPaginas > 1) {
            const delta = 1;
            const paginasMostradas = [];
            const itensPaginacao = [];
            for (let i = 1; i <= totalPaginas; i++) {
                if (i === 1 || i === totalPaginas || (i >= window.paginaAtualMateriaisAluno - delta && i <= window.paginaAtualMateriaisAluno + delta)) {
                    paginasMostradas.push(i);
                }
            }
            let anterior;
            for (let i of paginasMostradas) {
                if (anterior) {
                    if (i - anterior === 2) itensPaginacao.push(anterior + 1);
                    else if (i - anterior !== 1) itensPaginacao.push('...');
                }
                itensPaginacao.push(i);
                anterior = i;
            }

            htmlPaginacao = `
            <div class="paginacao-container">
                <button onclick="if(window.paginaAtualMateriaisAluno > 1) window.irParaPaginaMateriaisAluno(${window.paginaAtualMateriaisAluno - 1})" 
                        class="btn-pag-seta" style="opacity:${window.paginaAtualMateriaisAluno === 1 ? '0.5' : '1'}; cursor:${window.paginaAtualMateriaisAluno === 1 ? 'not-allowed' : 'pointer'};">
                    <i class="fa-solid fa-chevron-left"></i>
                </button>
                ${itensPaginacao.map(i => {
                    if (i === '...') return `<span class="pag-ellipsis">...</span>`;
                    const ativa = i === window.paginaAtualMateriaisAluno;
                    return `<button onclick="window.irParaPaginaMateriaisAluno(${i})" class="btn-pag-num ${ativa ? 'active' : ''}">${i}</button>`;
                }).join('')}
                <button onclick="if(window.paginaAtualMateriaisAluno < ${totalPaginas}) window.irParaPaginaMateriaisAluno(${window.paginaAtualMateriaisAluno + 1})" 
                        class="btn-pag-seta" style="opacity:${window.paginaAtualMateriaisAluno === totalPaginas ? '0.5' : '1'}; cursor:${window.paginaAtualMateriaisAluno === totalPaginas ? 'not-allowed' : 'pointer'};">
                    <i class="fa-solid fa-chevron-right"></i>
                </button>
            </div>`;
        }

        // Ajuste dinâmico da altura mínima para evitar pulos de layout
        const minHeight = isMobile ? '380px' : '525px';
        container.innerHTML = `<div style="min-height: ${minHeight};">${htmlCards}</div>${htmlPaginacao}`;
    };

    window.irParaPaginaMateriaisAluno = (num) => {
        window.paginaAtualMateriaisAluno = num;
        window.renderizarListaMateriaisAluno();
    };

    // --- LÓGICA DE SINCRONIZAÇÃO (ECONÔMICA) ---
    const monitorarMateriaisAluno = async () => {
        // Se já existe um cache, renderiza imediatamente
        if (window.cacheMateriaisAluno) {
            window.renderizarListaMateriaisAluno();
        }

        // Se já existe um listener ativo, não cria outro
        if (window.unsubscribeMateriaisAluno) return;
try {
            const alunoDoc = await getDoc(doc(db, "usuarios", userLogado.uid));
            if (!alunoDoc.exists()) {
                document.getElementById('lista-materiais-aluno-dados').innerHTML = '<p style="text-align:center; color:#64748b; padding:20px;">Perfil não encontrado.</p>';
                return;
            }
            
            const dadosAluno = alunoDoc.data();
            // Lógica para capturar o Nível/Semestre (Ex: 1º SEMESTRE) do perfil do aluno
            const nivelIdentificado = (dadosAluno.semestre || dadosAluno.turma || "").trim().toUpperCase();
            
            if (!nivelIdentificado) {
                document.getElementById('lista-materiais-aluno-dados').innerHTML = `
                    <div style="text-align:center; padding:40px; color:#64748b;">
                        <i class="fa-solid fa-graduation-cap" style="font-size:2rem; margin-bottom:10px;"></i>
                        <p>Semestre não vinculado ao seu perfil.</p>
                    </div>`;
                return;
            }

            // MAPEAMENTO ULTRA FLEXÍVEL DE CAMPOS (Curinga)
            let nivelAtual = (dadosAluno.semestre || dadosAluno.nivel || dadosAluno.turma || "").trim().toUpperCase();
            let idDoProfessor = dadosAluno.professorId || dadosAluno.professorResponsavelId || dadosAluno.idProfessor || dadosAluno.professor_id || dadosAluno.uidProfessor;

            // Se ainda estiver faltando algo, tentamos a recuperação profunda pela Turma
            // Buscamos qualquer campo que possa conter a senha/código da turma
            const senhaBusca = (dadosAluno.codigoTurma || dadosAluno.senha || dadosAluno.turma || dadosAluno.idTurma || "").trim();

            if ((!idDoProfessor || !nivelAtual || nivelAtual === "") && senhaBusca !== "") {
                try {
                    // Usamos getDocs direto do window.fsMethods para garantir acesso
                    const qTurmaRec = query(collection(db, "turmas"), where("senha", "==", senhaBusca));
                    const sTurmaRec = await window.fsMethods.getDocs(qTurmaRec);
                    
                    if (!sTurmaRec.empty) {
                        const dTurma = sTurmaRec.docs[0].data();
                        // Se o aluno não tinha o ID do professor, pegamos da turma encontrada
                        idDoProfessor = idDoProfessor || dTurma.professorResponsavelId || dTurma.professorId;
                        // Se o aluno não tinha semestre, pegamos da turma encontrada
                        nivelAtual = (dTurma.semestre || dTurma.nivel || "").trim().toUpperCase();
                    }
                } catch (errRec) { 
                    console.error("Falha na recuperação profunda:", errRec); 
                }
            }

            // Validação final antes de montar a busca do material
            if (!idDoProfessor || !nivelAtual || nivelAtual === "") {
                console.log("Debug Aluno:", { idDoProfessor, nivelAtual, senhaBusca });
                document.getElementById('lista-materiais-aluno-dados').innerHTML = `
                    <div style="text-align:center; padding:30px; background:#fff; border-radius:15px; border:2px dashed #cbd5e1;">
                        <i class="fa-solid fa-user-slash" style="font-size:2rem; color:#94a3b8; margin-bottom:10px;"></i>
                        <p style="font-weight:800; color:#003058; margin-bottom:5px;">Vínculo não reconhecido</p>
                        <p style="font-size:12px; color:#64748b;">Verifique se o seu perfil na coleção 'usuarios' possui o campo 'turma' com a senha correta.</p>
                    </div>`;
                return;
            }

            // Busca simplificada: Filtramos pelo ID do professor e o semestre exato do aluno
            // Isso garante que qualquer tipo de arquivo (PDF, Word, Imagem) apareça, desde que os campos batam
            const q = query(
                collection(db, "materialdeapoioprofessorclm"), 
                where("professorId", "==", idDoProfessor),
                where("semestre", "==", nivelAtual)
            );
            
            window.unsubscribeMateriaisAluno = onSnapshot(q, (snap) => {
                window.cacheMateriaisAluno = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                
                // Ordenação por data de envio (mais recentes primeiro)
                window.cacheMateriaisAluno.sort((a, b) => {
                    const dataA = a.dataEnvio?.seconds || 0;
                    const dataB = b.dataEnvio?.seconds || 0;
                    return dataB - dataA;
                });
                
                window.renderizarListaMateriaisAluno();
            }, (error) => {
                console.error("Erro ao carregar materiais do aluno:", error);
                const container = document.getElementById('lista-materiais-aluno-dados');
                if(container) container.innerHTML = '<p style="text-align:center; color:#ef4444; padding:20px;">Erro de permissão ao carregar arquivos.</p>';
            });
        } catch (e) {
            console.error("Erro ao monitorar materiais:", e);
        }
    };

    // Redesenha ao rotacionar ou redimensionar para aplicar a regra de 5 ou 7 cards
    window.removeEventListener('resize', window.renderizarListaMateriaisAluno);
    window.addEventListener('resize', window.renderizarListaMateriaisAluno);
    
    setTimeout(monitorarMateriaisAluno, 50);

    return `
    <style>
        .p4f-aluno-container { padding: 20px; font-family: 'Inter', sans-serif; max-width: 1100px; margin: 0 auto; }
        .header-aluno-material { margin-bottom: 25px; }
        .header-aluno-material h1 { color:#003058; font-weight: 800; margin:0; font-size: 24px; letter-spacing: -1px; }
        .header-aluno-material p { color:#94a3b8; margin:5px 0 0 0; font-size: 13px; font-weight: 500; }
        .card-material-item { margin-bottom: 10px; padding: 0 15px; border-left: 4px solid #003058; background: #fff; border-radius: 12px; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); height: 65px; box-sizing: border-box; transition: 0.2s; }
        .card-material-item:hover { transform: translateY(-2px); box-shadow: 0 6px 12px -2px rgba(0,0,0,0.1); }
        .card-material-info-container { display: flex; align-items: center; overflow: hidden; }
        .card-material-icon-box { padding: 6px 10px; border-radius: 8px; display: flex; align-items: center; gap: 6px; min-width: 60px; justify-content: center; }
        .card-material-icon-box i { font-size: 16px; }
        .card-material-icon-box span { font-size: 10px; font-weight: 900; }
        .card-material-text { padding-left: 15px; overflow: hidden; }
        .card-material-text h3 { margin:0; color:#003058; font-size: 14px; font-weight:700; }
        .card-material-text p { margin:2px 0 0 0; font-size:11px; color:#94a3b8; font-weight:500; }
        .card-material-actions { display: flex; align-items: center; gap: 15px; }
        .badge-semestre { color: #003058; font-size: 10px; font-weight: 800; background: #f0f7ff; padding: 4px 10px; border-radius: 6px; white-space:nowrap; }
        .btn-download-material { text-decoration:none; background:#003058; color:white; border-radius:10px; padding: 8px 15px; font-size: 12px; font-weight:700; display:flex; align-items:center; gap:6px; transition: 0.2s; }
        .paginacao-container { display:flex; justify-content:center; align-items:center; gap:8px; margin-top:15px; margin-bottom:10px; }
        .btn-pag-seta, .btn-pag-num { width:36px; height:36px; border-radius:10px; border:1px solid #e2e8f0; background:white; display:flex; align-items:center; justify-content:center; font-weight:700; font-size: 13px; color:#64748b; cursor:pointer; transition: 0.2s; }
        .btn-pag-num.active { background:#003058; color:white; border-color:#003058; }
        .pag-ellipsis { color:#94a3b8; width:20px; text-align:center; font-weight:700; }
        @media (max-width: 768px) { .header-aluno-material h1 { font-size: 20px; } .btn-text { display: none; } .btn-download-material { padding: 10px; border-radius: 50%; width: 35px; height: 35px; justify-content: center; flex-shrink: 0; } .badge-semestre { display: none; } .card-material-text h3 { font-size: 13px; max-width: none; } .card-material-icon-box { flex-shrink: 0; } }
        @keyframes fadeInAluno { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
    </style>
    <div class="p4f-aluno-container">
        <div class="header-aluno-material">
            <h1>MATERIAL DE APOIO</h1>
            <p>Arquivos e documentos compartilhados pelo seu professor.</p>
        </div>
        <div id="lista-materiais-aluno-dados" style="animation: fadeInAluno 0.5s ease-out;">
             <div style="text-align:center; padding:50px;">
                <i class="fa-solid fa-circle-notch fa-spin" style="font-size:2rem; color:#003058;"></i>
                <p style="margin-top:15px; color:#64748b; font-weight:600;">Carregando sua biblioteca...</p>
             </div>
        </div>
    </div>`;
});