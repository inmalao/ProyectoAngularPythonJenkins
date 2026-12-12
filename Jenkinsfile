// Funciona tanto en Multibranch (BRANCH_NAME) como en Pipeline desde SCM (GIT_BRANCH)
def esMain() { //creamos una pequeña función llamada esMain que actuará como un portero para saber si estamos en la rama principal.
    def rama = env.BRANCH_NAME ?: env.GIT_BRANCH ?: '' //A continuación, miramos el nombre de la rama en BRANCH_NAME, si está vacío miramos GIT_BRANCH, y si tampoco hay nada dejamos texto vacío ''.
    return rama in ['main', 'origin/main'] //devolvemos true (sí) si la rama es main u origin/main, y cerramos la función.
}

//Preparar la máquina y las variables
pipeline { //abrimos el bloque principal pipeline, que es como la carpeta general donde va todo el trabajo automático.
    parameters {
        choice(name: 'ENTORNO', choices: ['desarrollo', 'produccion'], description: 'Entorno de ejecución/despliegue')
        booleanParam(name: 'EJECUTAR_TEST', defaultValue: true, description: 'Indica si se ejecutan las etapas de tests')
    }
    agent any //con agent any le decimos a Jenkins que use cualquier máquina o ejecutor libre que tenga para hacer este trabajo.

    triggers {
        pollSCM('H/2 * * * *')
    }

    environment { //abrimos environment, que es como una libreta donde apuntamos datos que se repiten mucho.
        PY_HOST  = 'deploy@srv-python'  // Continuamos apuntando a qué servidor de Python y a qué servidor de Angular nos vamos a conectar por SSH con el usuario deploy.
        WEB_HOST = 'deploy@srv-angular' // En este caso, el servidor de Angular es srv-angular.
        PY_DIR   = '/opt/miapp-backend' //Seguimos apuntando la carpeta del backend en el servidor Python, dejando WEB_DIR vacío y guardando SSH_OPTS para que SSH no pregunte si confía en el servidor cada vez.
        WEB_DIR  = '/var/www/miapp'
        SSH_OPTS = '-o StrictHostKeyChecking=no'
    } //Para terminar esta libreta de variables, cerramos environment.

//Empezar las etapas y descargar el código
    stages { //abrimos stages, que es la lista de pasos en orden que va a seguir Jenkins.
        stage('Checkout') { //Seguimos con la etapa Checkout, que es la que descarga tu código desde GitHub a la máquina de Jenkins.
            steps { checkout scm }
        }
        stage('Info build') {
            steps {
                sh '''
                  echo "Job: ${JOB_NAME} | Build: #${BUILD_NUMBER} | Rama GIT_BRANCH: ${GIT_BRANCH}"
                  echo "Parametro ENTORNO: ${ENTORNO} | EJECUTAR_TEST: ${EJECUTAR_TEST}"
                '''
            }
        }
//Preparar y probar el backend de Python
//entramos en la carpeta backend y creamos un entorno virtual venv (una cajita aislada para Python), lo activamos e instalamos las librerías necesarias.
        stage('Backend: dependencias') {
            steps {
                dir('backend') {
                    sh '''
                      python3 -m venv venv
                      . venv/bin/activate
                      pip install -q -r requirements.txt pytest flake8
                    '''
                }
            }
        }

//con Backend: lint, se activa la cajita venv y pasa flake8 para revisar que el código de Python no tenga fallos raros ni líneas demasiado largas.
        stage('Backend: lint') {
            steps {
                dir('backend') {
                    sh '. venv/bin/activate && flake8 app.py tests --max-line-length=120'
                }
            }
        }

//Backend: tests pasa las pruebas automáticas con pytest, guarda el resultado en report.xml y en post { always ... } se lo entrega siempre a Jenkins para que lo muestre.
        stage('Tests en paralelo') {
            when { expression { params.EJECUTAR_TEST } }
            parallel {
                stage('Backend: tests') {
                    steps {
                        dir('backend') {
                            sh '. venv/bin/activate && pytest --junitxml=resultados.xml'
                        }
                    }
                    post {
                        always {
                            junit 'backend/resultados.xml'
                        }
                    }
                }
                stage('Frontend: tests') {
                    steps {
                        dir('frontend') {
                            sh 'npx ng test --watch=false --browsers=ChromeHeadlessCI'
                        }
                    }
                }
            }
        }


//Preparar y probar el frontend de Angular
//en Frontend: dependencias, entramos en frontend e instalamos los paquetes de Node que necesita Angular (el comentario recuerda usar npm ci cuando tengas package-lock.json subido).
        stage('Frontend: dependencias') {
            steps {
                // Con package-lock.json commiteado, cambiar por: npm ci
                dir('frontend') { sh 'npm install --no-audit --no-fund' }
            }
        }

//Frontend: tests, entra en frontend y ejecuta las pruebas de Angular una sola vez usando Chrome invisible (ChromeHeadlessCI).
        stage('Frontend: tests') {
            when { expression { params.EJECUTAR_TEST } }
            steps {
                dir('frontend') {
                    sh 'npx ng test --watch=false --browsers=ChromeHeadlessCI'
                }
            }
        }

//Frontend: build entra en frontend y fabrica la versión final lista para subir a la web.
        stage('Frontend: build') {
                    steps {
                        dir('frontend') { sh 'npx ng build --configuration production' }
                    }
                    post {
                        success {
                            archiveArtifacts artifacts: 'frontend/dist/**'
                        }
                    }
                }
        stage('Aprobacion despliegue') {
            when { expression { env.GIT_BRANCH == 'origin/main' } }
            options {
                timeout(time: 2, unit: 'MINUTES')
            }
            steps {
                input(
                    message: "¿Deseas desplegar a ${params.ENTORNO}?",
                    ok: 'Desplegar'
                )
            }
        }

//Subir y arrancar el backend en su servidor
//creamos la etapa Deploy backend y con when { expression { esMain() } } le decimos que solo se haga si estamos en la rama main.
        stage('Deploy backend') {
            when {expression { env.GIT_BRANCH == 'origin/main' } }
            steps {

//Seguimos cargando la clave privada guardada en Jenkins (ssh-deploy) y ponemos set -eu para que el comando pare de golpe si algo sale mal.
                sshagent(['ssh-deploy']) {
                    sh '''
                      set -eu

                      echo "[Deploy backend] Sincronizando archivos..."
                      rsync -az --delete \
                        --itemize-changes \
                        --exclude venv --exclude tests --exclude __pycache__ --exclude pytest.ini --exclude report.xml \
                        -e "ssh $SSH_OPTS" backend/ $PY_HOST:$PY_DIR/

                      echo "[Deploy backend] Instalando dependencias y reiniciando el servicio..."
                      ssh $SSH_OPTS $PY_HOST '
                        set -eu
                        cd /opt/miapp-backend &&
                        python3 -m venv venv &&
                        . venv/bin/activate &&
                        pip install -r requirements.txt &&
                        (sudo supervisorctl restart miapp-backend || sudo supervisorctl start miapp-backend)
                      '

                      echo "[Deploy backend] Despliegue terminado."
                    '''
                }
            }
        }
//primer echo: escribimos un aviso en el log y usamos rsync para copiar los archivos de backend/ al servidor Python sin copiar carpetas que sobran como venv o tests.
//segundo echo: Continuamos conectándonos por SSH al servidor Python para entrar en /opt/miapp-backend, preparar venv, instalar requirements.txt y reiniciar el servicio miapp-backend con supervisorctl.
//tercer echo: Para terminar esta etapa, mostramos el mensaje de que ha acabado y cerramos los bloques abiertos.

//Subir el frontend a su servidor
//abrimos la etapa Deploy frontend solo para la rama main, activamos la clave ssh-deploy y usamos rsync para mandar los archivos ya compilados de Angular al servidor web.
        stage('Deploy frontend') {
            when { expression { env.GIT_BRANCH == 'origin/main' } }
            steps {
                sshagent(['ssh-deploy']) {
                    sh '''
                      rsync -az --delete -e "ssh $SSH_OPTS" \
                        frontend/dist/tareas/browser/ $WEB_HOST:$WEB_DIR/
                    '''
                }
            }
        }

//Comprobar que todo funciona y poner el mensaje final
//la etapa Smoke test (también solo en main) hace peticiones con curl y reintenta varias veces para comprobar que el backend responde, la web carga y la ruta /api/tareas funciona.
        stage('Smoke test') {
            when { expression { env.GIT_BRANCH == 'origin/main' } }
            steps {
                sh '''
                  curl -f --retry 10 --retry-delay 2 --retry-connrefused http://srv-python:8000/api/health
                  curl -f --retry 5  --retry-delay 2 http://srv-angular/
                  curl -f --retry 5  --retry-delay 2 http://srv-angular/api/tareas
                '''
            }
        }
        stage('Verificar despliegue') {
            when { expression { env.GIT_BRANCH == 'origin/main' } }
            steps {
                retry(5) {
                    sh 'sleep 3 && curl -fsS http://srv-python:8000/api/health'
                }
                retry(5) {
                    sh 'sleep 3 && curl -fsS http://srv-angular/api/tareas'
                }
            }
        }    
        
        stage('Demo credencial') {
            steps {
                withCredentials([string(credentialsId: 'token-demo', variable: 'TOKEN_DEMO')]) {
                    sh 'echo "Token cargado: $TOKEN_DEMO"'
                }
            }
        }
    }

//Seguimos cerrando stages y abriendo post, que es el bloque final que escribe si todo salió bien (success) o si hubo algún fallo (failure).
    post {
       success {
            echo "EXITO: El pipeline ${env.JOB_NAME} #${env.BUILD_NUMBER} se ha ejecutado correctamente."
            emailext(
                to: 'inmalaoromero@gmail.com',
                subject: "EXITO: ${env.JOB_NAME} #${env.BUILD_NUMBER}",
                body: "El build #${env.BUILD_NUMBER} de ${env.JOB_NAME} se ha ejecutado correctamente."
            )
        }
        failure {
            echo "FALLO: El pipeline ${env.JOB_NAME} #${env.BUILD_NUMBER} ha fallado. Revisa la etapa con error."
            emailext(
                to: 'inmalaoromero@gmail.com',
                subject: "FALLO: ${env.JOB_NAME} #${env.BUILD_NUMBER}",
                body: "El build #${env.BUILD_NUMBER} de ${env.JOB_NAME} ha fallado. Revisa la etapa con error."
            )
        }
        always {
            echo "FIN: Ejecucion finalizada para ${env.JOB_NAME} #${env.BUILD_NUMBER} (estado: ${currentBuild.currentResult})."
        }
    }
} //Para terminar todo el archivo, cerramos la llave final de pipeline.
