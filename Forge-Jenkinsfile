def FRONTEND_SERVICES = ["shared-lib", "root-config", "root-container", "tb-cybersio-ui", "tb-thirdparty-ui", "tb-rbac"]

def BACKEND_SERVICES = [
    [name: "dist-api-gateway", needExtraPackages: false],
    [name: "tb-rbac-backend", needExtraPackages: true],
    [name: "ai-soc", needExtraPackages: false]  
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

            npm install copy-webpack-plugin webpack-node-externals \
            babel-loader @babel/core @babel/preset-env \
            --save-dev --legacy-peer-deps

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
    }
    
    environment {
        FRONTEND_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Frontend"
        BACKEND_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Backend"
        INFRA_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Infra"
        DOCKER_COMPOSE_FILE = "/home/jenkins/workspace/tb-CyberSIO/docker-compose.yaml"
        
        VERSION = "${params.VERSION}"
        BUILD_TYPE = "${params.BUILD_TYPE}"
    }
    
    stages {
        stage('Checkout') {
            steps {
                script {
                    deleteDir()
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

        stage('Git Info') {
            steps {
                sh '''
                pwd
                git status
                git branch
                git log --oneline -5
                git rev-parse HEAD
                '''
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
                            stage('shared-lib (Dependency)') {
                                buildFrontend('shared-lib')
                            }
                            
                            stage('Frontstack') {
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
                                rm -rvf ${versionFolder}
                                mkdir -p ${versionFolder}
                                
                                cp -r Backend/${service}/dist ${versionFolder}/
                                cp Backend/${service}/Dockerfile ${versionFolder}/ 2>/dev/null || true
                                cp Backend/${service}/system-packages.txt ${versionFolder}/ 2>/dev/null || true
                                cp Backend/${service}/package*.json ${versionFolder}/ 2>/dev/null || true
                            """
                        }
                    }
                }
            }
        }

        stage('Copy to Infra Directory') {
            when {
                expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend' || env.BUILD_TYPE == 'Frontend' }
            }
            steps {
                script {
                    def infraCopyMap = [
                        "root-config": [
                            baseDir: "Frontend",
                            items: [
                                [source: "public/config.json", dest: "config.json"],
                                [source: "config.txt", dest: "config.txt"],
                                [source: "microfrontends.json", dest: "microfrontends.json"],
                                [source: "generate_microfrontends.sh", dest: "generate_microfrontends.sh"]
                            ]
                        ],
                        "tb-rbac-backend": [
                            baseDir: "Backend",
                            items: [
                                [source: "config/rbac_model.conf", dest: "rbac_model.conf"],
                                [source: "config/abac_model.conf", dest: "abac_model.conf"]
                            ]
                        ]
                    ]
        
                    sh """
                        set -e
                        echo "[\\\$(date +%Y-%m-%d_%H:%M:%S)] 📁 Copying services to Infra directory..."
        
                        rm -rf ${env.INFRA_WORKSPACE}
                        mkdir -p ${env.INFRA_WORKSPACE}
        
                        for service in ${infraCopyMap.keySet().join(' ')}; do
                            mkdir -p ${env.INFRA_WORKSPACE}/\$service
                            echo "📁 Created directory: ${env.INFRA_WORKSPACE}/\$service"
                        done
                    """
        
                    infraCopyMap.each { service, config ->
                        def baseDir = config.baseDir
                        def items = config.items
        
                        sh """
                            if [ ! -d "${baseDir}/${service}" ]; then
                                echo "⚠️ ${service} directory not found in ${baseDir}/"
                                exit 0
                            fi
                        """
        
                        items.each { item ->
                            sh """
                                SOURCE="${baseDir}/${service}/${item.source}"
                                DEST="${env.INFRA_WORKSPACE}/${service}/${item.dest}"
        
                                if [ -e "\$SOURCE" ]; then
                                    if [ -d "\$SOURCE" ]; then
                                        cp -r "\$SOURCE" "\$DEST"
                                    else
                                        cp "\$SOURCE" "\$DEST"
                                    fi
                                    echo "✅ Copied ${baseDir}/${service}/${item.source} to Infra/${service}/${item.dest}"
                                else
                                    echo "⚠️ ${baseDir}/${service}/${item.source} not found, skipping..."
                                fi
                            """
                        }
                    }
        
                    sh """
                        echo ""
                        echo "[\\\$(date +%Y-%m-%d_%H:%M:%S)] 📁 Infra directory contents:"
                        ls -laR ${env.INFRA_WORKSPACE}/
                        echo ""
                        echo "[\\\$(date +%Y-%m-%d_%H:%M:%S)] ✅ Copy to Infra completed successfully"
                    """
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
                script {
                    def backendNames = BACKEND_SERVICES.collect { it.name }
                    def services = []
        
                    if (env.BUILD_TYPE == "Frontend") {
                        services = FRONTEND_SERVICES
                    } else if (env.BUILD_TYPE == "Backend") {
                        services = backendNames
                    } else {
                        services = [] // empty means ALL
                    }
        
                    def serviceList = services.join(" ")
        
                    sh """
                        set -e
        
                        echo "🧹 Cleaning previous containers..."
        
                        if [ -n "${serviceList}" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} stop ${serviceList} || true
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} rm -f ${serviceList} || true
                        else
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} down --remove-orphans --volumes || true
                        fi
        
                        echo "🚀 Starting containers..."
        
                        if [ -n "${serviceList}" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d ${serviceList}
                        else
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d
                        fi
        
                        echo "⏳ Waiting for containers to be healthy/running..."
        
                        TIMEOUT=60
                        INTERVAL=5
                        ELAPSED=0
        
                        while [ \$ELAPSED -lt \$TIMEOUT ]; do
                            echo "🔍 Checking container status... (\$ELAPSED/\$TIMEOUT sec)"
        
                            if [ -n "${serviceList}" ]; then
                                STATUS=\$(docker compose -f ${env.DOCKER_COMPOSE_FILE} ps ${serviceList} --format json)
                            else
                                STATUS=\$(docker compose -f ${env.DOCKER_COMPOSE_FILE} ps --format json)
                            fi
        
                            NOT_RUNNING=\$(echo "\$STATUS" | jq -s -r '.[] | select(.State != "running")')
        
                            if [ -z "\$NOT_RUNNING" ]; then
                                echo "✅ All containers are running!"
                                exit 0
                            fi
        
                            echo "⚠️ Some containers not running yet:"
                            echo "\$NOT_RUNNING"
        
                            sleep \$INTERVAL
                            ELAPSED=\$((ELAPSED + INTERVAL))
                        done
        
                        echo "❌ Timeout reached. Some containers failed to start!"
        
                        if [ -n "${serviceList}" ]; then
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} ps ${serviceList}
                        else
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} ps
                        fi
        
                        exit 1
                    """
                }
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
