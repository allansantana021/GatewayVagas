// Pipeline do gateway: testes -> imagem Docker -> deploy.
// Funciona em Jenkins Linux (sh) e Windows (bat). O Jenkins precisa conseguir executar "docker".

def executar(String comando) {
    if (isUnix()) {
        sh comando
    } else {
        bat comando
    }
}

pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }

    environment {
        IMAGEM = 'api-gateway'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        // Os testes rodam dentro do Docker (estágio "test"): se algum falhar, o build falha.
        stage('Testes') {
            steps {
                script {
                    executar("docker build --target test -t ${IMAGEM}:test .")
                }
            }
        }

        stage('Build da imagem') {
            steps {
                script {
                    executar("docker build --target runtime -t ${IMAGEM}:${env.BUILD_NUMBER} -t ${IMAGEM}:latest .")
                }
            }
        }

        stage('Deploy') {
            when {
                expression { env.BRANCH_NAME == null || env.BRANCH_NAME == 'main' }
            }
            steps {
                // Crie estas credenciais (tipo "Secret text") no Jenkins:
                //   gateway-jwt-secret, gateway-admin-senha, gateway-vagas-url, gateway-candidaturas-url
                withCredentials([
                    string(credentialsId: 'gateway-jwt-secret', variable: 'JWT_SECRET'),
                    string(credentialsId: 'gateway-admin-senha', variable: 'ADMIN_SENHA'),
                    string(credentialsId: 'gateway-vagas-url', variable: 'VAGAS_URL'),
                    string(credentialsId: 'gateway-candidaturas-url', variable: 'CANDIDATURAS_URL')
                ]) {
                    script {
                        executar('docker compose -p gateway up -d --build')
                    }
                }
            }
        }
    }

    post {
        success {
            echo 'Pipeline concluído. Gateway na porta 7531.'
        }
        failure {
            echo 'Pipeline falhou: veja o estágio marcado em vermelho no log.'
        }
        always {
            script {
                executar('docker image prune -f')
            }
        }
    }
}
