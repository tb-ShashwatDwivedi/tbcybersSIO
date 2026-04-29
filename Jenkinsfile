def FRONTEND_SERVICES = ["shared-lib", "root-config", "root-container", "tb-cybersio-ui", "tb-thirdparty-ui", "tb-rbac"]

def BACKEND_SERVICES = [
    [name: "dist-api-gateway", needExtraPackages: false],
    [name: "tb-rbac-backend", needExtraPackages: true]
]

/* =========================
   SIMPLE BUILD FUNCTIONS
   ========================= */

def buildFrontend(serviceName) {
    dir("Frontend/${serviceName}") {
        sh '''
            set -e

            if [ -f package-lock.json ]; then
                echo "Using npm ci"
                npm ci --legacy-peer-deps --no-audit --no-fund
            else
                echo "No lockfile, using npm install"
                npm install --legacy-peer-deps --no-audit --no-fund
            fi

            npm run build:webpack
        '''
    }
}

def buildBackend(serviceName) {
    dir("Backend/${serviceName}") {
        sh '''
            set -e

            npm ci --legacy-peer-deps --no-audit --no-fund
            npm run build
        '''
    }
}

def buildBackendWithExtras(serviceName) {
    dir("Backend/${serviceName}") {
        sh '''
            set -e

            npm ci --legacy-peer-deps --no-audit --no-fund

            npm install copy-webpack-plugin
            npm install webpack-node-externals
            npm install babel-loader @babel/core @babel/preset-env --save-dev

            npm run build
        '''
    }
}

pipeline {
    agent { label 'agent-127' }
    
    tools {
        nodejs 'NodeJS_24.5.0'
    }
    
    options {
        skipDefaultCheckout(true)
        timestamps()
        timeout(time: 2, unit: 'HOURS')
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }
    
    parameters {
        choice(
            name: 'BUILD_TYPE',
            choices: ['Default', 'Frontend', 'Backend'],
            description: 'Select build scope'
        )
        
        choice(
            name: 'VERSION',
            choices: ['2.2.17', '2.2.16', '2.2.15', '2.2.14', '2.2.13'],
            description: 'Release version'
        )
        
        string(
            name: 'CYB_MF_HOST_IP',
            defaultValue: '192.168.0.127',
            description: 'Frontend host IP'
        )
    }
    
    environment {
        FRONTEND_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Frontend"
        BACKEND_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Backend"
        DOCKER_COMPOSE_FILE = "/home/jenkins/workspace/tb-CyberSIO/docker-compose.yaml"
        
        VERSION = "${params.VERSION}"
        CYB_MF_HOST_IP = "${params.CYB_MF_HOST_IP}"
        BUILD_TYPE = "${params.BUILD_TYPE}"
    }
    
    stages {
        stage('Checkout') {
            steps {
                script {
                    checkout scm
                    echo "✅ Repository checked out successfully"
                    
                    sh """
                        echo "📁 Repository structure:"
                        ls -la
                        echo ""
                        echo "📁 Frontend services:"
                        ls -la Frontend/ || echo "Frontend directory not found"
                        echo ""
                        echo "📁 Backend services:"
                        ls -la Backend/ || echo "Backend directory not found"
                    """
                }
            }
        }
        
        stage('Build') {
            parallel {
                stage('Frontend') {
                    when {
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend' }
                    }
                    steps {
                        script {
                            stage('Build: shared-lib (Dependency)') {
                                buildFrontend('shared-lib')
                            }
                            
                            stage('Build the rest frontend') {
                                def frontendBuilds = [:]
                                def otherServices = FRONTEND_SERVICES.findAll { it != 'shared-lib' }
                                for (svc in otherServices) {
                                    def serviceName = svc
                                    frontendBuilds[serviceName] = {
                                        buildFrontend(serviceName)
                                    }
                                }
                                
                                if (frontendBuilds.size() > 0) {
                                    parallel frontendBuilds
                                }
                            }
                        }
                    }
                }
                
                stage('Backend') {
                    when {
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend' }
                    }
                    steps {
                        script {
                            def backendBuilds = [:]
                            
                            for (backend in BACKEND_SERVICES) {
                                def svc = backend.name
                                def needExtras = backend.needExtraPackages
                            
                                backendBuilds[svc] = {
                                    if (needExtras) {
                                        buildBackendWithExtras(svc)
                                    } else {
                                        buildBackend(svc)
                                    }
                                }
                            }
                            
                            parallel backendBuilds
                        }
                    }
                }
            }
        }
        
        /* ===== REST OF YOUR PIPELINE UNCHANGED ===== */
        
        stage('Artifacts Generation') {
            steps {
                script {
                    if (env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend') {
                        sh """
                            set -e
                            echo "📁 Preparing frontend artifacts..."
                            
                            rm -rf ${env.FRONTEND_WORKSPACE}
                            mkdir -p ${env.FRONTEND_WORKSPACE}
                            
                            cd Frontend
                            for svc in ${FRONTEND_SERVICES.join(" ")}; do
                                if [ -d "\$svc/dist" ]; then
                                    mkdir -p ${env.FRONTEND_WORKSPACE}/\$svc
                                    cp -r \$svc/dist ${env.FRONTEND_WORKSPACE}/\$svc/
                                    cp -r \$svc/*.sh ${env.FRONTEND_WORKSPACE}/\$svc/
                                    cp \$svc/Dockerfile ${env.FRONTEND_WORKSPACE}/\$svc/ 2>/dev/null || true
                                else
                                    echo "❌ \$svc/dist not found!"
                                    exit 1
                                fi
                            done
                        """
                    }
                    
                    if (env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend') {
                        for (backend in BACKEND_SERVICES) {
                            def service = backend.name
                            def versionFolder = "${env.BACKEND_WORKSPACE}/${service}"
                            
                            sh """
                                set -e
                                rm -rf ${versionFolder}
                                mkdir -p ${versionFolder}
                                
                                cp -r Backend/${service}/dist ${versionFolder}/
                                cp Backend/${service}/Dockerfile ${versionFolder}/ 2>/dev/null || true
                            """
                        }
                    }
                }
            }
        }

        stage('Certificate Generation') {
            steps {
                script {
                    sh """
                        set -e
        
                        CERT_DIR="/home/jenkins/workspace/tb-CyberSIO/certs"
        
                        mkdir -p \$CERT_DIR
                        cd \$CERT_DIR
        
                        if [ ! -f certificate.pem ] || [ ! -f key.pem ]; then
                            echo "🔐 Generating SSL certificates..."
        
                            openssl req -x509 -nodes -days 365 \\
                            -newkey rsa:2048 \\
                            -keyout key.pem \\
                            -out certificate.pem \\
                            -subj "/C=IN/ST=DL/L=Delhi/O=Cybersio/OU=DevOps/CN=localhost"
        
                            echo "✅ Certificates generated"
                        else
                            echo "✅ Certificates already exist, skipping..."
                        fi
        
                        ls -la
                    """
                }
            }
        }
        
        stage('Docker Build') {
            steps {
                script {
                    def backendNames = BACKEND_SERVICES.collect { it.name }.join(" ")
        
                    sh """
                        if [ ! -f "${env.DOCKER_COMPOSE_FILE}" ]; then
                            echo "❌ docker-compose.yaml not found"
                            exit 1
                        fi
        
                        export DOCKER_BUILDKIT=1
                        export COMPOSE_DOCKER_CLI_BUILD=1
                        
                        echo "🐳 Building Docker images..."
                        
                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${FRONTEND_SERVICES.join(" ")}
                        
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${backendNames}
                        
                        else
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel
                        fi
                    """
                }
            }
        }
        
        stage('Docker Run & Validate') {
            steps {
                sh """
                    set -e
        
                    echo "🧹 Cleaning previous containers..."
                    docker compose -f ${env.DOCKER_COMPOSE_FILE} down --remove-orphans --volumes 2>/dev/null || true
        
                    echo "🚀 Starting containers..."
                    docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d
        
                    echo "⏳ Waiting for containers to be healthy/running..."
        
                    TIMEOUT=60
                    INTERVAL=5
                    ELAPSED=0
        
                    while [ \$ELAPSED -lt \$TIMEOUT ]; do
                        echo "🔍 Checking container status... (\$ELAPSED/\$TIMEOUT sec)"
        
                        # Get status of all containers
                        STATUS=\$(docker compose -f ${env.DOCKER_COMPOSE_FILE} ps --format json)
        
                        # Check if all are running
                        NOT_RUNNING=\$(echo "\$STATUS" | jq -r '.[] | select(.State != "running")')
        
                        if [ -z "\$NOT_RUNNING" ]; then
                            echo "✅ All containers are running!"
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} ps
                            exit 0
                        fi
        
                        sleep \$INTERVAL
                        ELAPSED=\$((ELAPSED + INTERVAL))
                    done
        
                    echo "❌ Validation failed: Some containers are not running"
                    docker compose -f ${env.DOCKER_COMPOSE_FILE} ps
        
                    echo "📜 Container logs (last 50 lines):"
                    docker compose -f ${env.DOCKER_COMPOSE_FILE} logs --tail=50
        
                    exit 1
                """
            }
        }
    }
    
    post {
        success {
            echo "🎉 BUILD SUCCESSFUL"
        }
        failure {
            echo "❌ BUILD FAILED"
        }
        always {
            cleanWs()
        }
    }
}
